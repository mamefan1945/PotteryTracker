'use strict';
var CACHE_NAME = 'pottery-manager-shell-v1';
var SHELL = ['./','./index.html','./app.css','./app.js','./manifest.webmanifest','../assets/branding/app_icon.png'];
self.addEventListener('install',function(event){
  event.waitUntil(caches.open(CACHE_NAME).then(function(cache){return cache.addAll(SHELL);}).then(function(){return self.skipWaiting();}));
});
self.addEventListener('activate',function(event){
  event.waitUntil(caches.keys().then(function(keys){return Promise.all(keys.map(function(key){if(key!==CACHE_NAME)return caches.delete(key);}));}).then(function(){return self.clients.claim();}));
});
self.addEventListener('fetch',function(event){
  var request=event.request;
  if(request.method!=='GET'||new URL(request.url).origin!==self.location.origin)return;
  event.respondWith(caches.match(request).then(function(cached){
    var network=fetch(request).then(function(response){
      if(response&&response.ok){var copy=response.clone();caches.open(CACHE_NAME).then(function(cache){cache.put(request,copy);});}
      return response;
    });
    return cached||network.catch(function(){return caches.match('./index.html');});
  }));
});