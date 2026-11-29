(function () {
  'use strict';
  // Safari 12 (including iPhone 6 on iOS 12) lacks the native dialog API.
  // Supply the small subset used by this app so the core forms remain usable.
  var dialogProbe = document.createElement('dialog');
  if (typeof dialogProbe.showModal !== 'function') {
    HTMLElement.prototype.showModal = function () {
      this.setAttribute('open', '');
      this.setAttribute('role', 'dialog');
      document.body.classList.add('modal-fallback-open');
    };
    HTMLElement.prototype.close = function () {
      this.removeAttribute('open');
      if (!document.querySelector('dialog[open]')) document.body.classList.remove('modal-fallback-open');
    };
  }
  var DB_NAME = 'pottery-manager-web';
  var DB_VERSION = 1;
  var categories = {
    piece: {label:'Pieces', singular:'piece', icon:'spa', description:'Track your work from the first forming stage through finished pieces.', stages:['Wet','Leather hard','Bone dry','Bisque fired','Glazed','Finished'], nameLabel:'Piece name', detailLabel:'Clay body (optional)', stageLabel:'Current stage', notesLabel:'Notes (optional)'},
    material: {label:'Materials', singular:'material', icon:'palette', description:'Keep track of clay bodies, glazes, tools, and studio supplies.', stages:['Clay body','Glaze','Ingredient','Other'], nameLabel:'Material name', detailLabel:'Type or quantity (optional)', stageLabel:'Material category', notesLabel:'Notes (optional)'},
    firing: {label:'Firings', singular:'firing', icon:'local_fire_department', description:'Record kiln firings, temperatures, cones, and results.', stages:['Bisque','Glaze firing','Other'], nameLabel:'Firing name / load', detailLabel:'Kiln (optional)', stageLabel:'Firing type', notesLabel:'Notes (optional)'},
    sale: {label:'For Sale', singular:'sale listing', icon:'storefront', description:'Manage finished work and prepare marketplace listing drafts.', stages:['Draft','Ready to list','Listed','Sold'], nameLabel:'Item name', detailLabel:'Asking price (e.g. 48.00 USD)', stageLabel:'Sale status', notesLabel:'Description, dimensions, materials, care and shipping details'},
    journal: {label:'Journal', singular:'journal entry', icon:'menu_book', description:'Capture studio notes, experiments, ideas, and observations.', stages:['Observation','Experiment','Glaze test','Idea','General note'], nameLabel:'Entry title', detailLabel:'Project or topic (optional)', stageLabel:'Entry type', notesLabel:'Journal entry'}
  };
  var tab = 'studio', records = [], links = [], editingId = null, photoData = [], db = null, toastTimer = null;
  function $(id) { return document.getElementById(id); }
  function openDb() {
    return new Promise(function(resolve,reject) {
      var request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = function() {
        var d = request.result;
        if (!d.objectStoreNames.contains('records')) d.createObjectStore('records',{keyPath:'id',autoIncrement:true});
        if (!d.objectStoreNames.contains('links')) d.createObjectStore('links',{keyPath:'key'});
      };
      request.onsuccess = function() { db=request.result; resolve(db); };
      request.onerror = function() { reject(request.error); };
    });
  }
  function store(name,mode) { return db.transaction(name,mode).objectStore(name); }
  function getAll(name) { return new Promise(function(resolve,reject){var r=store(name,'readonly').getAll();r.onsuccess=function(){resolve(r.result||[]);};r.onerror=function(){reject(r.error);};}); }
  function put(name,value) { return new Promise(function(resolve,reject){var r=store(name,'readwrite').put(value);r.onsuccess=function(){resolve(r.result);};r.onerror=function(){reject(r.error);};}); }
  function remove(name,key) { return new Promise(function(resolve,reject){var r=store(name,'readwrite').delete(key);r.onsuccess=function(){resolve();};r.onerror=function(){reject(r.error);};}); }
  function refresh() { return Promise.all([getAll('records'),getAll('links')]).then(function(v){records=v[0].sort(function(a,b){return b.createdAt.localeCompare(a.createdAt)||b.id-a.id;});links=v[1];render();}); }
  function saveRecord(data) {
    var record = {category:data.category,title:data.title.trim(),detail:(data.detail||'').trim(),stage:data.stage||'',notes:(data.notes||'').trim(),date:data.date||new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10),photos:data.photos||[],createdAt:data.createdAt||new Date().toISOString()};
    var operation = editingId ? (record.id=editingId,put('records',record).then(function(){return editingId;})) : put('records',record);
    return operation.then(function(id){return setLinks(id,data.linkIds||[]);});
  }
  function setLinks(id,ids) {
    var existing=links.filter(function(l){return l.a===id||l.b===id;});
    return Promise.all(existing.map(function(l){return remove('links',l.key);})).then(function(){
      var tasks=ids.filter(function(other){return other!==id;}).map(function(other){var a=Math.min(id,other),b=Math.max(id,other);return put('links',{key:a+':'+b,a:a,b:b,createdAt:new Date().toISOString()});});
      return Promise.all(tasks);
    });
  }
  function related(id) {var ids=[];links.forEach(function(l){if(l.a===id)ids.push(l.b);if(l.b===id)ids.push(l.a);});return records.filter(function(r){return ids.indexOf(r.id)!==-1;});}
  function linkedIds(id) {return related(id).map(function(r){return r.id;});}
  function escapeHtml(s) {return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function dateLabel(value) {var d=new Date(value);return isNaN(d.getTime())?'':d.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});}
  function toast(message) {var el=$('toast');el.textContent=message;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(function(){el.classList.remove('show');},2600);}
  function count(category) {return records.filter(function(r){return r.category===category;}).length;}
  function renderNav() {
    var nav=$('navigation'), mobile=$('mobile-navigation');
    nav.querySelectorAll('[data-tab]').forEach(function(b){b.classList.toggle('active',b.getAttribute('data-tab')===tab);});
    var items=[{key:'studio',label:'Studio',icon:'home'}].concat(Object.keys(categories).map(function(k){return {key:k,label:categories[k].label,icon:categories[k].icon};}));
    mobile.innerHTML=items.map(function(item){return '<button data-tab="'+item.key+'" class="'+(tab===item.key?'active':'')+'" aria-current="'+(tab===item.key?'page':'false')+'"><span class="material-symbols-outlined">'+item.icon+'</span><span class="nav-caption">'+item.label+'</span></button>';}).join('');
    Object.keys(categories).forEach(function(k){$('count-'+k).textContent=count(k);});
  }
  function render() {
    renderNav();
    var isStudio=tab==='studio', cfg=categories[tab];
    $('dashboard').hidden=!isStudio;$('records-view').hidden=isStudio;
    $('page-title').textContent=isStudio?'Studio':cfg.label;
    $('page-description').textContent=isStudio?'Your pottery workspace':cfg.description;
    $('add-button').hidden=isStudio;
    if(!isStudio) $('add-button').innerHTML='<span>＋</span> Add '+cfg.singular;
    if(isStudio) renderDashboard(); else renderRecords();
  }
  function renderDashboard() {
    var cards=[
      ['piece','Pieces','Track pottery from wet clay to finished work'],
      ['material','Materials','Catalog clay bodies, glazes and ingredients'],
      ['firing','Firings','Record kiln loads, cones and firing results'],
      ['sale','For Sale','Prepare listings for finished pottery']
    ];
    $('dashboard').innerHTML=
      '<div class="native-welcome"><h2>Your pottery workspace</h2><p>Keep track of the work you make, the materials you use, and every kiln firing. Your records are stored locally on this device.</p></div>'+
      '<div class="home-menu">'+cards.map(function(item){return '<button class="home-menu-card" data-tab="'+item[0]+'"><span class="material-symbols-outlined home-menu-icon">'+categories[item[0]].icon+'</span><span class="home-menu-copy"><strong>'+item[1]+'</strong><small>'+item[2]+'</small></span><span class="material-symbols-outlined home-menu-arrow">chevron_right</span></button>';}).join('')+
      '</div>';
  }
  function card(r) {
    var c=categories[r.category], rel=related(r.id), photo=r.photos&&r.photos.length?r.photos[0]:'';
    var image=photo?'<button type="button" class="record-image photo-open" data-action="view" data-id="'+r.id+'" aria-label="View photos of '+escapeHtml(r.title)+'"><img src="'+photo+'" alt=""></button>':'<div class="record-image"><span class="material-symbols-outlined">'+c.icon+'</span></div>';
    var chips=rel.slice(0,4).map(function(x){return '<span class="chip">'+escapeHtml(x.title)+'</span>';}).join('');
    var categoryLabel=r.category==='pieces'?'':'<span class="category-tag">'+c.label+'</span>';
    return '<article class="record-card" data-id="'+r.id+'">'+image+'<div class="record-body"><div class="record-topline">'+categoryLabel+(r.stage?'<span class="stage-tag">'+escapeHtml(r.stage)+'</span>':'')+'</div><h3>'+escapeHtml(r.title)+'</h3>'+(r.detail?'<p class="record-detail">'+escapeHtml(r.detail)+'</p>':'')+(r.notes?'<p class="record-notes">'+escapeHtml(r.notes)+'</p>':'')+(chips?'<div class="chips">'+chips+'</div>':'')+'</div><div class="card-actions"><button class="small-button" data-action="view" data-id="'+r.id+'">View</button><button class="small-button" data-action="edit" data-id="'+r.id+'">Edit</button><button class="small-button" data-action="delete" data-id="'+r.id+'">Delete</button></div></article>';
  }
  function renderRecords() {
    var query=$('search-input').value.toLowerCase(), list=records.filter(function(r){return r.category===tab&&[r.title,r.detail,r.stage,r.notes].join(' ').toLowerCase().indexOf(query)!==-1;});
    $('result-count').textContent=list.length+' '+(list.length===1?'record':'records');
    $('record-list').innerHTML=list.length?list.map(card).join(''):'<div class="empty-state"><span class="empty-icon material-symbols-outlined">'+categories[tab].icon+'</span><h3>No '+categories[tab].label.toLowerCase()+' yet</h3><p>Tap the add button to create your first '+categories[tab].singular+'.</p></div>';
  }
  function openRecord(id) {
    var r=records.filter(function(x){return x.id===id;})[0];if(!r)return;
    editingId=id;$('record-form').dataset.category=r.category;photoData=(r.photos||[]).slice();
    $('record-dialog-title').textContent='Edit '+categories[r.category].singular;
    $('record-title').value=r.title;$('record-detail').value=r.detail||'';$('record-date').value=r.date||(r.createdAt||new Date().toISOString()).slice(0,10);$('record-notes').value=r.notes||'';
    $('record-name-label').textContent=categories[r.category].nameLabel;$('detail-label').textContent=categories[r.category].detailLabel;$('stage-label').textContent=categories[r.category].stageLabel;$('notes-label').textContent=categories[r.category].notesLabel;
    $('stage-field').hidden=false;
    fillStages(r.category,r.stage);
    $('record-photos').value='';renderPhotoPreview();renderLinkOptions(r.category,id,linkedIds(id));
    $('record-form').querySelector('.primary-button[type="submit"]').textContent='Save changes';
    $('record-dialog').showModal();
  }
  function fillStages(category,selected) {
    var options=categories[category].stages;
    $('record-stage').innerHTML='<option value="">Choose status</option>'+options.map(function(s){return '<option value="'+escapeHtml(s)+'" '+(selected===s?'selected':'')+'>'+escapeHtml(s)+'</option>';}).join('');
  }
  function renderLinkOptions(category,id,selected) {
    var candidates=records.filter(function(r){return r.id!==id&&r.category!==category;});
    if(category==='sale') candidates=candidates.filter(function(r){return r.category==='piece'&&(r.stage==='Finished'||selected.indexOf(r.id)!==-1);});
    $('link-options').innerHTML=candidates.length?candidates.map(function(r){return '<label class="link-option"><input type="checkbox" value="'+r.id+'" '+(selected.indexOf(r.id)!==-1?'checked':'')+'> <span>'+escapeHtml(categories[r.category].singular)+' · '+escapeHtml(r.title)+'</span></label>';}).join(''):'<span class="hint">No other records available to link yet.</span>';
    if(category==='sale') $('link-options').addEventListener('change',function(e){if(e.target.type==='checkbox'&&e.target.checked){Array.prototype.forEach.call($('link-options').querySelectorAll('input'),function(i){if(i!==e.target)i.checked=false;});$('record-title').value=records.filter(function(r){return r.id===Number(e.target.value);})[0].title;}});
  }
  function addRecord(category) {
    editingId=null;photoData=[];$('record-dialog-title').textContent='Add '+categories[category].singular;
    $('record-form').dataset.category=category;$('record-form').reset();$('record-name-label').textContent=categories[category].nameLabel;$('detail-label').textContent=categories[category].detailLabel;$('stage-label').textContent=categories[category].stageLabel;$('notes-label').textContent=categories[category].notesLabel;
    fillStages(category,'');$('stage-field').hidden=false;$('record-date').value=new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);renderPhotoPreview();renderLinkOptions(category,null,[]);
    $('record-form').querySelector('.primary-button[type="submit"]').textContent='Save record';
    $('record-dialog').showModal();
  }
  function renderPhotoPreview() {$('photo-preview').innerHTML=photoData.map(function(p){return '<img class="photo-thumb" src="'+p+'" alt="Selected photo">';}).join('');}
  function resizeImage(file) {
    return new Promise(function(resolve,reject){var reader=new FileReader();reader.onload=function(){var img=new Image();img.onload=function(){var scale=Math.min(1,1800/Math.max(img.width,img.height)),canvas=document.createElement('canvas');canvas.width=Math.round(img.width*scale);canvas.height=Math.round(img.height*scale);canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);resolve(canvas.toDataURL('image/jpeg',.82));};img.onerror=reject;img.src=reader.result;};reader.onerror=reject;reader.readAsDataURL(file);});
  }
  var detailPhotoIndex = 0;
  function renderDetailGallery(r) {
    var photos=r.photos||[];
    if(!photos.length)return '';
    var index=Math.max(0,Math.min(detailPhotoIndex,photos.length-1));
    return '<div class="detail-gallery" data-gallery-id="'+r.id+'"><img class="detail-photo" src="'+photos[index]+'" alt="'+escapeHtml(r.title)+' photo '+(index+1)+' of '+photos.length+'" draggable="false">'+(photos.length>1?'<div class="gallery-controls"><button type="button" class="gallery-arrow" data-gallery-prev aria-label="Previous photo" '+(index===0?'disabled':'')+'>‹</button><span class="gallery-count">'+(index+1)+' / '+photos.length+'</span><button type="button" class="gallery-arrow" data-gallery-next aria-label="Next photo" '+(index===photos.length-1?'disabled':'')+'>›</button></div>':'')+'</div>';
  }
  function showDetail(id) {
    var r=records.filter(function(x){return x.id===id;})[0];if(!r)return;var rel=related(id);detailPhotoIndex=0;
    $('detail-content').innerHTML='<div class="dialog-heading"><div><div class="eyebrow">'+categories[r.category].label.toUpperCase()+'</div><h2>'+escapeHtml(r.title)+'</h2></div><button class="icon-button close-dialog" aria-label="Close">×</button></div>'+renderDetailGallery(r)+'<div class="detail-meta">'+escapeHtml(r.detail)+' '+(r.stage?'· '+escapeHtml(r.stage):'')+' · '+dateLabel(r.date||r.createdAt)+'</div><p class="detail-notes">'+escapeHtml(r.notes||'No notes added.')+'</p>'+(rel.length?'<h3>Related records</h3><div class="chips">'+rel.map(function(x){return '<span class="chip">'+escapeHtml(categories[x.category].label)+' · '+escapeHtml(x.title)+'</span>';}).join('')+'</div>':'')+(r.category==='sale'?'<button class="primary-button" style="margin-top:18px" data-action="listing" data-id="'+id+'">Prepare marketplace listing</button>':'');
    $('detail-dialog').showModal();
  }
  function moveDetailPhoto(delta) {
    var gallery=$('detail-content').querySelector('.detail-gallery');if(!gallery)return;
    var id=Number(gallery.getAttribute('data-gallery-id')),r=records.filter(function(x){return x.id===id;})[0];if(!r)return;
    detailPhotoIndex=Math.max(0,Math.min((r.photos||[]).length-1,detailPhotoIndex+delta));
    var replacement=renderDetailGallery(r),holder=document.createElement('div');holder.innerHTML=replacement;
    gallery.replaceWith(holder.firstElementChild);
  }
  function deleteRecord(id) {
    var r=records.filter(function(x){return x.id===id;})[0];if(!r||!confirm('Delete "'+r.title+'" and its relationships?'))return;
    var relatedLinks=links.filter(function(l){return l.a===id||l.b===id;});
    Promise.all(relatedLinks.map(function(l){return remove('links',l.key);})).then(function(){return remove('records',id);}).then(function(){return refresh();}).then(function(){toast('Record deleted.');});
  }
  function listingText(id,platform) {
    var sale=records.filter(function(r){return r.id===id;})[0],piece=related(id).filter(function(r){return r.category==='piece';})[0];
    var title=piece?piece.title:sale.title,desc=sale.notes||piece&&piece.notes||'Handmade ceramic pottery. Add dimensions, materials, finish, and care details before publishing.',price=sale.detail||'';
    if(platform==='Instagram')return title+'\n\n'+desc+'\n\nPrice: '+price+'\n\n#handmadepottery #ceramics #pottery #ceramicart';
    return title+' — Handmade Ceramic Pottery\n\n'+desc+'\n\nPrice: '+price+'\n\nReview dimensions, shipping, care instructions, and listing details before publishing.';
  }
  function exportBackup() {
    return Promise.all([getAll('records'),getAll('links')]).then(function(v){
      var photoData={}, nativeRecords=v[0].map(function(r){
        var paths=(r.photos||[]).map(function(data,index){
          var key='web-photo-'+r.id+'-'+index+'.jpg';
          photoData[key]=data.indexOf('base64,')!==-1?data.split('base64,')[1]:data;
          return key;
        });
        return {id:r.id,category:r.category,title:r.title,detail:r.detail||'',stage:r.stage||'',notes:r.notes||'',photos:JSON.stringify(paths),created_at:r.createdAt};
      });
      var nativeLinks=v[1].map(function(l){return {record_id:l.a,related_record_id:l.b,created_at:l.createdAt||new Date().toISOString()};});
      var payload={format:'pottery-manager-backup',formatVersion:1,createdAt:new Date().toISOString(),records:nativeRecords,links:nativeLinks,photos:photoData};
      var blob=new Blob([JSON.stringify(payload)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');
      a.href=url;a.download='pottery-manager-backup-'+new Date().toISOString().slice(0,10)+'.json';document.body.appendChild(a);a.click();a.parentNode.removeChild(a);
      setTimeout(function(){URL.revokeObjectURL(url);},1000);
      $('backup-status').textContent='Backup file prepared. Save it somewhere safe, such as iCloud Drive or Google Drive.';
    });
  }
  function importBackup(file) {
    var reader=new FileReader();reader.onload=function(){try{
      var data=JSON.parse(reader.result);
      if(data.format!=='pottery-manager-backup'||data.formatVersion!==1||!Array.isArray(data.records)||!Array.isArray(data.links))throw new Error('Unsupported backup file.');
      var importedRecords=data.records.map(function(r){
        var photos=[];
        if(Array.isArray(r.photos)) photos=r.photos.slice();
        else if(typeof r.photos==='string') {
          var paths=JSON.parse(r.photos),map=data.photos||{};
          photos=paths.map(function(path){var value=map[path];if(typeof value!=='string')throw new Error('Backup is missing a photo.');return value.indexOf('data:')===0?value:'data:image/jpeg;base64,'+value;});
        } else throw new Error('Backup contains invalid photos.');
        return {id:r.id,category:r.category,title:r.title,detail:r.detail||'',stage:r.stage||'',notes:r.notes||'',photos:photos,createdAt:r.createdAt||r.created_at||new Date().toISOString()};
      });
      var ids={};importedRecords.forEach(function(r){if(typeof r.id!=='number'||!categories[r.category]||typeof r.title!=='string'||!Array.isArray(r.photos))throw new Error('Backup contains an invalid record.');ids[r.id]=true;});
      var importedLinks=data.links.map(function(l){var a=typeof l.a==='number'?l.a:l.record_id,b=typeof l.b==='number'?l.b:l.related_record_id;if(!ids[a]||!ids[b]||a>=b)throw new Error('Backup contains an invalid relationship.');return {key:a+':'+b,a:a,b:b,createdAt:l.createdAt||l.created_at||new Date().toISOString()};});
      if(!confirm('Restore '+importedRecords.length+' records? This replaces all current records and links on this device.'))return;
      var tx=db.transaction(['records','links'],'readwrite'),rs=tx.objectStore('records'),ls=tx.objectStore('links');rs.clear();ls.clear();
      importedRecords.forEach(function(r){rs.put(r);});importedLinks.forEach(function(l){ls.put(l);});
      tx.oncomplete=function(){refresh().then(function(){ $('backup-status').textContent='Backup restored successfully.';toast('Backup restored.');});};
      tx.onerror=function(){$('backup-status').textContent='Restore failed: '+tx.error;};
    }catch(e){$('backup-status').textContent='Restore failed: '+e.message;}};reader.readAsText(file);
  }
  function handleAction(action,id) {
    if(action==='add-current')addRecord(tab);
    if(action==='add-piece')addRecord('piece');
    if(action==='backup')$('backup-dialog').showModal();
    if(action==='view')showDetail(id);
    if(action==='edit')openRecord(id);
    if(action==='delete')deleteRecord(id);
    if(action==='listing') {
      var content=listingText(id,'Etsy');
      $('detail-content').innerHTML='<div class="dialog-heading"><div><div class="eyebrow">MARKETPLACE DRAFT</div><h2>Prepare listing</h2></div><button class="icon-button close-dialog">×</button></div><label class="field"><span>Marketplace</span><select id="listing-platform"><option>Etsy</option><option>eBay</option><option>Facebook Marketplace</option><option>Instagram</option></select></label><textarea id="listing-copy" rows="10" style="width:100%;margin-top:12px;border:1px solid var(--line);border-radius:8px;padding:10px;font:12px inherit">'+escapeHtml(content)+'</textarea><button class="primary-button" id="copy-listing" style="margin-top:12px">Copy listing draft</button>';
      $('listing-platform').addEventListener('change',function(){ $('listing-copy').value=listingText(id,this.value);});
      $('copy-listing').addEventListener('click',function(){var text=$('listing-copy').value;if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(text).then(function(){toast('Listing copied.');});else{$('listing-copy').select();document.execCommand('copy');toast('Listing copied.');}});
    }
  }
  document.addEventListener('click',function(e){
    var nav=e.target.closest('[data-tab]');if(nav){tab=nav.getAttribute('data-tab');$('search-input').value='';render();return;}
    var galleryControl=e.target.closest('[data-gallery-prev],[data-gallery-next]');if(galleryControl){moveDetailPhoto(galleryControl.hasAttribute('data-gallery-next')?1:-1);return;}
    var action=e.target.closest('[data-action]');if(action){handleAction(action.getAttribute('data-action'),Number(action.getAttribute('data-id')));return;}
    if(e.target.classList.contains('close-dialog')){var dlg=e.target.closest('dialog');if(dlg)dlg.close();}
  });
  var galleryTouchStart=null;
  $('detail-content').addEventListener('touchstart',function(e){if(e.touches&&e.touches.length===1)galleryTouchStart=e.touches[0].clientX;},{passive:true});
  $('detail-content').addEventListener('touchend',function(e){if(galleryTouchStart===null||!e.changedTouches||!e.changedTouches.length)return;var dx=e.changedTouches[0].clientX-galleryTouchStart;galleryTouchStart=null;if(Math.abs(dx)>45)moveDetailPhoto(dx<0?1:-1);},{passive:true});
  $('add-button').addEventListener('click',function(){if(tab==='studio'){addRecord('piece');}else addRecord(tab);});
  $('search-input').addEventListener('input',renderRecords);
  $('backup-button').addEventListener('click',function(){$('backup-status').textContent='';$('backup-dialog').showModal();});
  $('about-button').addEventListener('click',function(){$('about-dialog').showModal();});
  fetch('./version.json',{cache:'no-store'}).then(function(r){if(!r.ok)throw new Error('Version unavailable');return r.json();}).then(function(v){var el=$('app-version');if(el){el.textContent='Version '+v.version+' · '+(v.deployedAt?new Date(v.deployedAt).toLocaleDateString(undefined,{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'}):'date unavailable')+(v.commit?' · '+v.commit:'');}}).catch(function(){$('app-version').textContent='Version information unavailable while offline.';});
  $('about-button-top').addEventListener('click',function(){$('about-dialog').showModal();});
  $('export-backup').addEventListener('click',function(){exportBackup().catch(function(e){$('backup-status').textContent='Backup failed: '+e.message;});});
  $('import-backup').addEventListener('change',function(){if(this.files&&this.files[0])importBackup(this.files[0]);this.value='';});
  $('record-photos').addEventListener('change',function(){var files=Array.prototype.slice.call(this.files||[]);Promise.all(files.map(resizeImage)).then(function(images){photoData=photoData.concat(images);renderPhotoPreview();}).catch(function(){toast('One or more photos could not be loaded.');});});
  $('record-form').addEventListener('submit',function(e){
    e.preventDefault();var category=this.dataset.category|| (editingId?records.filter(function(r){return r.id===editingId;})[0].category:tab);
    var selected=Array.prototype.slice.call($('link-options').querySelectorAll('input:checked')).map(function(i){return Number(i.value);});
    if(category==='sale'&&selected.length!==1){toast('Choose one finished piece to add for sale.');return;}
    if(category==='sale'&&selected.length===1){var p=records.filter(function(r){return r.id===selected[0];})[0];if(!p||p.category!=='piece'||(p.stage!=='Finished'&&linkedIds(editingId).indexOf(p.id)===-1)){toast('Only finished pieces can be listed for sale.');return;}}
    saveRecord({category:category,title:$('record-title').value,detail:$('record-detail').value,stage:$('record-stage').value,notes:$('record-notes').value,date:$('record-date').value,photos:photoData,linkIds:selected}).then(function(){$('record-dialog').close();return refresh();}).then(function(){toast('Record saved.');}).catch(function(e){toast('Could not save: '+e.message);});
  });
  window.addEventListener('online',function(){$('connection-state').innerHTML='<i></i> Online · local data';});
  window.addEventListener('offline',function(){$('connection-state').innerHTML='<i></i> Offline ready';});
  if('serviceWorker' in navigator)window.addEventListener('load',function(){navigator.serviceWorker.register('./service-worker.js').catch(function(){});});
  openDb().then(refresh).catch(function(e){toast('Database could not open: '+e.message);});
})();