import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';

import 'studio_database.dart';

/// Portable, self-contained backup format. Photos are embedded so backups can
/// move between devices and operating systems without relying on local paths.
class BackupService {
  BackupService._();

  static const formatVersion = 1;

  static Future<Uint8List> createBackup() async {
    final db = await StudioDatabase.instance.database;
    final records = await db.query('studio_records', orderBy: 'id ASC');
    final links = await db.query('record_links', orderBy: 'record_id ASC, related_record_id ASC');
    final photoData = <String, String>{};

    for (final row in records) {
      final encodedPaths = (jsonDecode((row['photos'] as String?) ?? '[]') as List).cast<String>();
      for (final path in encodedPaths) {
        if (photoData.containsKey(path)) continue;
        final file = File(path);
        if (!await file.exists()) {
          throw StateError('A photo referenced by "${row['title']}" is missing. Backup was not created.');
        }
        photoData[path] = base64Encode(await file.readAsBytes());
      }
    }

    final document = <String, Object?>{
      'format': 'pottery-manager-backup',
      'formatVersion': formatVersion,
      'createdAt': DateTime.now().toUtc().toIso8601String(),
      'records': records,
      'links': links,
      'photos': photoData,
    };
    return Uint8List.fromList(utf8.encode(const JsonEncoder.withIndent('  ').convert(document)));
  }

  /// Replaces the current studio data only after the backup has been validated.
  static Future<int> restoreBackup(Uint8List bytes) async {
    final decoded = jsonDecode(utf8.decode(bytes));
    if (decoded is! Map<String, dynamic> ||
        decoded['format'] != 'pottery-manager-backup' ||
        decoded['formatVersion'] != formatVersion ||
        decoded['records'] is! List ||
        decoded['links'] is! List ||
        decoded['photos'] is! Map) {
      throw const FormatException('This is not a supported Pottery Manager backup.');
    }

    final records = (decoded['records'] as List).cast<Map<String, dynamic>>();
    final links = (decoded['links'] as List).cast<Map<String, dynamic>>();
    final photoData = (decoded['photos'] as Map).cast<String, dynamic>();

    final ids = <int>{};
    for (final record in records) {
      final id = record['id'];
      if (id is! int || !ids.add(id) ||
          record['category'] is! String ||
          record['title'] is! String ||
          record['created_at'] is! String ||
          record['photos'] is! String) {
        throw const FormatException('The backup contains an invalid record.');
      }
      final paths = (jsonDecode(record['photos'] as String) as List).cast<String>();
      for (final path in paths) {
        if (photoData[path] is! String) {
          throw const FormatException('The backup is missing an image referenced by a record.');
        }
      }
    }
    for (final link in links) {
      if (link['record_id'] is! int ||
          link['related_record_id'] is! int ||
          !ids.contains(link['record_id']) ||
          !ids.contains(link['related_record_id'])) {
        throw const FormatException('The backup contains an invalid record relationship.');
      }
    }

    final root = await getApplicationDocumentsDirectory();
    final folder = Directory(p.join(root.path, 'record_photos'));
    await folder.create(recursive: true);
    final restoredPhotos = <String, String>{};
    for (final entry in photoData.entries) {
      final extension = p.extension(entry.key).isEmpty ? '.jpg' : p.extension(entry.key);
      final destination = p.join(folder.path, 'restore_${DateTime.now().microsecondsSinceEpoch}_${restoredPhotos.length}$extension');
      await File(destination).writeAsBytes(base64Decode(entry.value as String), flush: true);
      restoredPhotos[entry.key] = destination;
    }

    final db = await StudioDatabase.instance.database;
    await db.transaction((txn) async {
      await txn.delete('record_links');
      await txn.delete('studio_records');
      for (final source in records) {
        final row = Map<String, Object?>.from(source);
        final oldPaths = (jsonDecode(source['photos'] as String) as List).cast<String>();
        row['photos'] = jsonEncode(oldPaths.map((path) => restoredPhotos[path]).toList());
        await txn.insert('studio_records', row);
      }
      for (final link in links) {
        await txn.insert('record_links', {
          'record_id': link['record_id'],
          'related_record_id': link['related_record_id'],
          'created_at': link['created_at'] ?? DateTime.now().toIso8601String(),
        });
      }
    });
    return records.length;
  }
}
