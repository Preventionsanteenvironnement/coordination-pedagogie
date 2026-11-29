/* Format partagé site / UBEO. Aucun dossier élève, nom de personnel ou texte libre. */
(function(root,factory){'use strict';const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.CPBesoins=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const categories=['cours','exam','sortie','pfmp'],natures=['souhait','ponctuel','remplacement','structurel','evenement'],poles=['PSR_MELEC','AGORA','CAPA','MDA','BTS',''];
 const matieres=['Cours','Mathématiques','Français','Histoire-géographie','PSE','Espagnol','Anglais','EPS','Sciences','Enseignement professionnel','Arts appliqués','Accompagnement','Français langue étrangère','Chef-d’œuvre','Co-enseignement français','Co-enseignement mathématiques'];
 function date(s){return typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&!isNaN(Date.parse(s+'T12:00:00Z'))&&new Date(s+'T12:00:00Z').toISOString().slice(0,10)===s;}
 function plus(s,n){return new Date(Date.parse(s+'T12:00:00Z')+n*864e5).toISOString().slice(0,10);}
 function lundi(s){if(!date(s))throw Error('Date incorrecte.');const j=new Date(s+'T12:00:00Z').getUTCDay();return plus(s,-((j+6)%7));}
 function entier(x){return Number.isInteger(x)&&x>=0&&x<=40;}
 function heure(s){return typeof s==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(s);}
 function exact(o,keys){if(!o||typeof o!=='object'||Array.isArray(o)||Object.keys(o).some(k=>!keys.includes(k))||keys.some(k=>!Object.prototype.hasOwnProperty.call(o,k)))throw Error('Champs non autorisés ou incomplets.');}
 function iso(s){return typeof s==='string'&&/^\d{4}-\d\d-\d\dT/.test(s)&&!isNaN(Date.parse(s))&&new Date(s).toISOString()===s;}
 function valider(x){
  exact(x,['version','lundi','sourceMaj','creneaux']);
  if((x.version!==1&&x.version!==2)||!date(x.lundi)||lundi(x.lundi)!==x.lundi||!iso(x.sourceMaj)||!Array.isArray(x.creneaux)||x.creneaux.length>1200)throw Error('Semaine non valide.');
  /* 29/11/2026 — 0.9.206 (Brahim) : trois champs FACULTATIFS, sans aucun nom ni texte libre : numero (« CCF 1 »,
     repris à l'identique sur l'affiche imprimée), salle (libellé de l'emploi du temps ou de l'épreuve), partielle (une
     demande urgente accepte une présence sur une partie de la plage). Un ancien envoi sans eux reste valide. */
  const ids=new Set(),BASE=['id','date','debut','fin','classes','pole','categorie','matiere','nature','souhaitees','prevues','restantes','ponctuel'],OPTION=['numero','salle','partielle'];
  for(const c of x.creneaux){if(!c||typeof c!=='object'||Array.isArray(c))throw Error('Champs non autorisés ou incomplets.');exact(c,BASE.concat(OPTION.filter(k=>Object.prototype.hasOwnProperty.call(c,k))));
   if(c.numero!==undefined&&(typeof c.numero!=='string'||!/^(CCF|Sortie|PFMP|Autre|Urgence) [1-9][0-9]{0,2}$/.test(c.numero)))throw Error('Numéro de besoin incorrect.');
   if(c.salle!==undefined&&(typeof c.salle!=='string'||!/^[0-9A-Za-zÀ-ÖØ-öø-ÿ' ._,+()/-]{1,60}$/.test(c.salle)))throw Error('Salle incorrecte.');
   if(c.partielle!==undefined&&typeof c.partielle!=='boolean')throw Error('Présence partielle incorrecte.');
   if(typeof c.id!=='string'||!/^c[0-9]{1,5}$/.test(c.id)||ids.has(c.id))throw Error('Identifiant de créneau incorrect.');ids.add(c.id);
   if(!date(c.date)||c.date<x.lundi||c.date>plus(x.lundi,6)||!heure(c.debut)||!heure(c.fin)||c.fin<=c.debut)throw Error('Horaire de créneau incorrect.');
   if(!Array.isArray(c.classes)||!c.classes.length||c.classes.length>12||c.classes.some(k=>typeof k!=='string'||!/^[A-Z0-9][A-Z0-9 _+–-]{0,39}$/.test(k)))throw Error('Code de classe incorrect.');
   if(!poles.includes(c.pole)||!categories.includes(c.categorie)||!natures.includes(c.nature)||!matieres.includes(c.matiere)||typeof c.ponctuel!=='boolean'||![c.souhaitees,c.prevues,c.restantes].every(entier)||c.restantes!==Math.max(0,c.souhaitees-c.prevues))throw Error('Besoin incorrect.');
  }
  if(JSON.stringify(x).length>700000)throw Error('Semaine trop volumineuse.');return JSON.parse(JSON.stringify(x));
 }
 function matiere(v){const s=String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[œŒ]/g,'oe').toLowerCase();
  if(/\bfle\b|francais langue/.test(s))return 'Français langue étrangère';if(/chef.*oeuvre|\bcdo\b/.test(s))return 'Chef-d’œuvre';if(/co.ens|co enseign/.test(s)&&/math/.test(s))return 'Co-enseignement mathématiques';if(/co.ens|co enseign/.test(s)&&/franc/.test(s))return 'Co-enseignement français';
  if(/math/.test(s))return 'Mathématiques';if(/franc/.test(s))return 'Français';if(/hist|geo/.test(s))return 'Histoire-géographie';if(/\bpse\b|prevent/.test(s))return 'PSE';if(/espagn/.test(s))return 'Espagnol';if(/angl/.test(s))return 'Anglais';if(/\beps\b|sport|physique.*educ/.test(s))return 'EPS';if(/scien|chim|phys/.test(s))return 'Sciences';if(/art.*appl/.test(s))return 'Arts appliqués';if(/pro|atelier|elect|melec|agora|techni/.test(s))return 'Enseignement professionnel';return 'Cours';}
 /* Salle : on garde seulement les caractères permis, sans jamais inventer (0.9.206). */
 function salle(v){const s=String(v||'').replace(/\s+/g,' ').trim().slice(0,60);return /^[0-9A-Za-zÀ-ÖØ-öø-ÿ' ._,+()/-]{1,60}$/.test(s)?s:'';}
 return {valider,date,lundi,plus,matiere,salle,categories,matieres,poles};
});
