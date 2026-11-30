/* Aperçu du 29/11/2026 (maquette validée par Brahim) : besoins rangés par priorité, plusieurs jours,
   moment de la journée, heures d'un même cours réunies. Consultation seule : aucune écriture Firebase.
   Les données et leur format viennent de contrat.js, partagé avec UBEO.
   29/11/2026 (UBEO 0.9.206) : page principale du QR code ; numéro commun avec l'affiche de la salle des personnels,
   salle, « une partie de la plage suffit » pour une urgence. Champs facultatifs : un ancien envoi s'affiche sans eux. */
(function(){'use strict';
 const C=window.CPBesoins,$=id=>document.getElementById(id),esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const GROUPES=[['exam','CCF et examens'],['sortie','Sorties et activités'],['pfmp','Stages PFMP'],['urgence','Urgences des enseignants'],['remplacement','AESH absente à remplacer'],['souhait','Souhaits à l’année']];
 const JOURS=['Lun.','Mar.','Mer.','Jeu.','Ven.','Sam.','Dim.'],JOURS_LONG=['lundi','mardi','mercredi','jeudi','vendredi','samedi','dimanche'];
 const MOMENTS=[['','Toute la journée'],['matin','Le matin'],['apres','L’après-midi']];
 const SOUHAITS_VISIBLES=3;
 const params=new URLSearchParams(location.search);
 const aujourdHui=new Intl.DateTimeFormat('fr-CA',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()),jourSemaine=new Date(aujourdHui+'T12:00:00Z').getUTCDay();
 const lundiCourant=C.lundi(jourSemaine===0||jourSemaine===6?C.plus(C.lundi(aujourdHui),7):aujourdHui);
 let monday=C.date(params.get('semaine'))?C.lundi(params.get('semaine')):params.get('demo')==='1'?'2026-11-30':lundiCourant;
 let week=null,jours=[],moment='',souhaitsOuverts=false,unsubscribe=null,generation=0,mode='serveur',db=null,FS=null,depuisCache=true,echec=false;

 /* 30/11/2026 (Brahim : « un truc instantané ») — les CCF saisis par les enseignants (mes-ccf) arrivent ici en direct, sans passer par UBEO.
    Copie sans nom ni texte libre. Tout est relu avec des listes fermées ; ce qu'UBEO publie déjà (même jour, même heure, même classe) n'est pas répété. */
 const VITRINE=params.get('essai')==='ccf'?'8dbbd659f2186fb673afb009d36c0892382d7bc32cb64dc9072ce609ce447312':'16da8f7314305c925f526b30cbc7e43ba73e2e6adfd6f505509b268b06ab7a34',V_CLASSES=["C1PSR", "C2PSR", "C1CAN", "C2CAN", "C1VAN", "C2VAN", "C1HORT", "C2HORT", "C1JP", "C2JP", "B2MELEC", "B1MELEC", "BTMELEC", "B2GATL1", "B2GATL2", "B1AGO1", "B1AGO2", "BTAGO1", "BTAGO2", "BTS1 SAM", "BTS2 SAM"],V_MAT=["Anglais", "Anglais-dnl", "AP", "AP français", "AP maths", "Arts appliqués", "Atelier artistique", "Cannage-paillage", "CEJM", "Chef-d’œuvre", "Chorale", "Co-ens. français", "Co-ens. maths", "Com. technique", "Culture générale", "Eco-gestion", "Economie-droit", "Ens. pro AGORA", "EPS", "Espagnol", "Fle", "Francais", "Français · hist-géo", "Gestion de projet", "Gestion rh - bts", "Hist-géo EMC", "Langues a-b bts", "Maths", "Maths-sciences", "MP1 · Éco. entreprise", "MP2 · Maintenance", "MP3 · Tech. pro", "MP3/4 · Tech. pro", "MP3/4 · TP", "Physique-chimie", "Processus admin.", "Projet bcp", "PSE", "Reception", "Réalisation MELEC", "Sc. appliquées", "Soutien au parcours", "Tp production", "Tp service", "Vannerie"],V_TYPES=['CCF','CCF blanc','Épreuve','Devoir','Bac blanc','Sortie','Autre'];
 const V_LIB={'Francais':'Français','Maths':'Mathématiques','Ens. pro AGORA':'Enseignement professionnel','Economie-droit':'Économie-droit','Hist-géo EMC':'Histoire-géographie','Fle':'FLE'};
 const heureV=s=>typeof s==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(s),poleV=c=>/^(B1AGO|BTAGO|B2GATL)/.test(c)?'AGORA':/MELEC|PSR/.test(c)?'PSR_MELEC':/HORT|JP/.test(c)?'CAPA':/CAN|VAN/.test(c)?'MDA':'BTS';
 let ccfs=[],ccfDirect=false;
 function lireVitrine(m){const l=[];Object.keys(m&&typeof m==='object'?m:{}).slice(0,600).forEach(k=>{const x=m[k];if(!x||typeof x!=='object'||x.id!==k||x.supprime===true||!C.date(x.date)||!heureV(x.d)||!heureV(x.f)||x.f<=x.d||!Array.isArray(x.cl))return;
  const classes=[...new Set(x.cl)].filter(c=>V_CLASSES.includes(c)),type=V_TYPES.includes(x.type)?x.type:'CCF';if(!classes.length)return;const n=/^[0-6]$/.test(x.n||'')?+x.n:2*classes.length,mat=V_MAT.includes(x.m)?V_LIB[x.m]||x.m:'';
  l.push({id:k,date:x.date,debut:x.d,fin:x.f,classes,pole:poleV(classes[0]),categorie:type==='Sortie'?'sortie':'exam',matiere:[type,mat].filter(Boolean).join(' · '),nature:'evenement',souhaitees:n,prevues:0,restantes:n,ponctuel:true,salle:C.salle(x.salle)});});return l;}
 const enPlus=()=>mode==='demo'?[]:ccfs.filter(c=>c.date>=monday&&c.date<=C.plus(monday,6)&&!(week?.creneaux||[]).some(u=>u.categorie===c.categorie&&u.date===c.date&&u.debut===c.debut&&u.classes.some(k=>c.classes.includes(k))));
 function ecouterCcf(){FS.onSnapshot(FS.doc(db,'coordination_ccf',VITRINE),{includeMetadataChanges:true},s=>{ccfs=lireVitrine(s.exists()?(s.data()||{}).ccf:null);ccfDirect=!s.metadata.fromCache;rendre();if(!echec)etatSync(depuisCache);},()=>{ccfDirect=false;});}
 const fmt=d=>new Intl.DateTimeFormat('fr-FR',{day:'numeric',month:'short',timeZone:'Europe/Paris'}).format(new Date(d+'T12:00:00Z'));
 const h=t=>t.replace(':',' h ');
 const stamp=s=>new Intl.DateTimeFormat('fr-FR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',timeZone:'Europe/Paris'}).format(new Date(s));
 const cle=()=>'cp-besoins-v2:'+monday;
 function lireCache(){try{const d=C.valider(JSON.parse(localStorage.getItem(cle())));return d.lundi===monday?d:null;}catch(_){return null;}}
 function garderCache(d){try{localStorage.setItem(cle(),JSON.stringify(d));}catch(_){}}
 function etat(message,alerte){$('connexion').textContent=message;$('connexion').className='connection'+(alerte?' warning':'');}
 function etatSync(cache){const vieux=week&&Date.now()-Date.parse(week.sourceMaj)>120000;
  etat((mode==='demo'?'Démonstration fictive · ':!navigator.onLine?'Téléphone hors connexion · ':cache?'Copie gardée sur ce téléphone · ':'')+(week?'Données UBEO du '+stamp(week.sourceMaj)+(vieux?' (pas d’envoi récent : le poste du lycée est peut-être éteint).':'.'):'Aucune semaine publiée reçue.')+(ccfDirect?' CCF saisis en ligne : en direct.':''),!!(cache||vieux||!navigator.onLine));}

 /* Groupe de priorité d'un créneau : l'ordre de « Besoins en AESH » dans UBEO. */
 function groupe(c){if(c.categorie!=='cours')return c.categorie;if(c.nature==='ponctuel')return 'urgence';if(c.nature==='remplacement')return 'remplacement';return 'souhait';}
 /* Les heures qui se suivent d'un même cours (même jour, classes, matière, nature, nombres) ne font qu'une carte. */
 function reunir(l){const tri=l.slice().sort((a,b)=>a.date.localeCompare(b.date)||a.classes.join().localeCompare(b.classes.join())||a.matiere.localeCompare(b.matiere)||a.debut.localeCompare(b.debut));const out=[];
  for(const c of tri){const p=out.find(x=>x.date===c.date&&x.fin===c.debut&&x.classes.join()===c.classes.join()&&x.matiere===c.matiere&&x.nature===c.nature&&x.categorie===c.categorie&&x.souhaitees===c.souhaitees&&x.prevues===c.prevues&&x.pole===c.pole&&(x.numero||'')===(c.numero||'')&&(x.salle||'')===(c.salle||'')&&x.partielle===c.partielle);
   if(p)p.fin=c.fin;else out.push(Object.assign({},c));}
  return out.sort((a,b)=>a.date.localeCompare(b.date)||a.debut.localeCompare(b.debut)||a.classes.join().localeCompare(b.classes.join()));}
 /* 29/11/2026 (Brahim : « c'est l'élève qui est au centre ») : vocabulaire des textes officiels,
    circulaire n° 2017-084 — on accompagne des élèves ; « il manque 2 AESH » n'est plus employé. */
 /* 29/11/2026 (règle de Brahim) : une demande urgente accepte toujours un remplacement ; ailleurs,
    « AESH ponctuelle bienvenue » quand l'enseignant l'a cochée. Masquer les cours « toujours la même AESH »
    attend qu'UBEO envoie cette préférence : aujourd'hui, « ponctuel: false » ne distingue pas un refus
    d'une absence de réponse. */
 function texteBesoin(c,g){
  if(g==='souhait')return c.souhaitees?'Accompagnement souhaité : '+c.souhaitees+' AESH':'Accompagnement à préciser';
  if(c.categorie==='sortie'&&c.souhaitees===0)return 'Accompagnement à préciser';
  return c.restantes?'Accompagnement à assurer : '+c.restantes+' AESH':'Accompagnement assuré';}
 function boutons(id,liste,actif,clic){$(id).innerHTML=liste.map(([k,t])=>`<button type="button" data-k="${esc(k)}" aria-pressed="${actif(k)}">${esc(t)}</button>`).join('');$(id).onclick=e=>{const b=e.target.closest('[data-k]');if(b){clic(b.dataset.k);rendre();}};}

 function rendre(){const extra=enPlus();rendreSemaine(week?{...week,creneaux:week.creneaux.concat(extra)}:extra.length?{creneaux:extra}:null);}
 function rendreSemaine(week){
  const ecart=Math.round((Date.parse(monday)-Date.parse(lundiCourant))/(7*864e5));
  $('titreSemaine').textContent=ecart===0?'Cette semaine':ecart===1?'Semaine prochaine':ecart===-1?'Semaine dernière':'Semaine du '+fmt(monday);
  $('periode').textContent=fmt(monday)+' – '+fmt(C.plus(monday,4));$('semaine').value=monday;
  const visibles=[0,1,2,3,4];if(week?.creneaux.some(c=>c.date>C.plus(monday,4)))visibles.push(5,6);
  const dates=visibles.map(j=>C.plus(monday,j));jours=jours.filter(d=>dates.includes(d));
  boutons('jours',[['','Toute la semaine']].concat(visibles.map(j=>[C.plus(monday,j),JOURS[j]+' '+Number(C.plus(monday,j).slice(8))])),k=>k?jours.includes(k):!jours.length,
   k=>{if(!k)jours=[];else jours=jours.includes(k)?jours.filter(d=>d!==k):dates.filter(d=>d===k||jours.includes(d));if(jours.length===dates.length)jours=[];});
  boutons('moments',MOMENTS,k=>k===moment,k=>{moment=k;});
  const ancienne=$('classe').value,classes=[...new Set((week?.creneaux||[]).flatMap(c=>c.classes))].sort();
  $('classe').innerHTML='<option value="">Toutes les classes</option>'+classes.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('');$('classe').value=classes.includes(ancienne)?ancienne:'';
  const pole=$('pole').value,classe=$('classe').value,couverts=$('couverts').checked;
  const garde=(week?.creneaux||[]).filter(c=>(!jours.length||jours.includes(c.date))&&(moment!=='matin'||c.debut<'12:30')&&(moment!=='apres'||c.fin>'13:00')&&(!pole||c.pole===pole)&&(!classe||c.classes.includes(classe))&&(couverts||c.restantes>0||c.souhaitees===0&&c.categorie==='sortie'));
  const cartes=reunir(garde);let html='';
  for(const [g,titre] of GROUPES){const l=cartes.filter(c=>groupe(c)===g);if(!l.length)continue;const plie=g==='souhait'&&!souhaitsOuverts&&l.length>SOUHAITS_VISIBLES;
   html+=`<div class="groupe c-${g}"><h2><span>${titre}</span><span>${l.length}</span></h2>`+(plie?l.slice(0,SOUHAITS_VISIBLES):l).map(c=>{const j=(new Date(c.date+'T12:00:00Z').getUTCDay()+6)%7;
    return `<article class="need"><div class="quand">${c.numero?'<span class="num">'+esc(c.numero)+'</span>':''}${JOURS[j]} ${Number(c.date.slice(8))} · ${h(c.debut)} – ${h(c.fin)}</div><div class="classe">${esc(c.classes.join(' + '))}</div><div class="matiere">${esc(c.matiere)}${c.salle?' · '+esc(c.salle):''}</div><div class="besoin">${texteBesoin(c,g)}</div>${c.categorie==='pfmp'?'<div class="note">Seulement ces horaires, pas toute la période de stage.</div>':g==='urgence'?'<div class="note">Demande de l’enseignant pour ce cours : remplacement accepté.'+(c.partielle===true?' Une partie de la plage suffit.':c.partielle===false?' Toute la plage est demandée.':'')+'</div>':(g==='souhait'||g==='remplacement')&&c.ponctuel?'<div class="ok">AESH ponctuelle bienvenue</div>':''}</article>`;}).join('')
    +(plie?`<button type="button" class="voir" id="voirSouhaits">Voir les ${l.length-SOUHAITS_VISIBLES} autres souhaits</button>`:'')+'</div>';}
  $('resultats').innerHTML=html||`<div class="empty"><strong>${week?'Aucun besoin pour ce choix':'Aucune semaine publiée reçue'}</strong>${week?'Essayez d’autres jours ou un autre moment.':'Cela ne veut pas dire qu’il n’y a aucun besoin : vérifiez sur le tableau.'}</div>`;
  const v=$('voirSouhaits');if(v)v.onclick=()=>{souhaitsOuverts=true;rendre();};
  const qui=jours.length?jours.map(d=>JOURS_LONG[(new Date(d+'T12:00:00Z').getUTCDay()+6)%7]).join(', ').replace(/, ([^,]*)$/,' et $1'):'toute la semaine';
  $('resume').textContent=week?cartes.length+' besoin'+(cartes.length>1?'s':'')+' · '+qui+(moment==='matin'?', le matin':moment==='apres'?', l’après-midi':''):'';
 }

 async function firestore(){if(FS)return;const config={apiKey:'AIzaSyBj_GXG8ln3GAxNXxiJkT2HPSWIHJpc1lA',authDomain:'coordination-pedagogie.firebaseapp.com',projectId:'coordination-pedagogie',appId:'1:526058585010:web:ba4dd6d9c8281ba5bf02ab'};
  const api=await import('https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js');const app=(await import('https://www.gstatic.com/firebasejs/10.8.1/firebase-app.js')).initializeApp(config,'besoins-semaine');db=api.getFirestore(app);FS=api;ecouterCcf();}
 async function charger(){const gen=++generation;if(unsubscribe){unsubscribe();unsubscribe=null;}week=null;mode='serveur';echec=false;depuisCache=true;souhaitsOuverts=false;
  if(params.get('demo')==='1'){mode='demo';$('mode').textContent='Données fictives';try{const d=C.valider(await (await fetch('demo.json',{cache:'no-store'})).json());if(gen!==generation)return;week=d.lundi===monday?d:{...d,lundi:monday,creneaux:[]};etatSync(false);}catch(_){etat('La démonstration ne se charge pas.',true);}rendre();return;}
  week=lireCache();rendre();if(week)etatSync(true);else etat('Connexion…',false);
  try{await firestore();if(gen!==generation)return;unsubscribe=FS.onSnapshot(FS.doc(db,'coordination_besoins_semaine',monday),{includeMetadataChanges:true},snap=>{if(gen!==generation)return;
   if(!snap.exists()){if(!snap.metadata?.fromCache){week=null;etat('Aucune semaine publiée à cette date. Vérifiez sur le tableau.',true);}else etatSync(true);rendre();return;}
   try{const raw=snap.data(),d=C.valider({version:raw.version,lundi:raw.lundi,sourceMaj:raw.sourceMaj,creneaux:typeof raw.creneaux==='string'?JSON.parse(raw.creneaux):raw.creneaux});if(d.lundi!==monday)throw Error('Semaine différente');week=d;depuisCache=!!snap.metadata?.fromCache;echec=false;garderCache(d);etatSync(depuisCache);rendre();}catch(_){echec=true;etat('Données reçues non valides. La dernière copie éventuelle reste affichée.',true);}
  },()=>{if(gen!==generation)return;echec=true;etat('Tableau indisponible.'+(week?' Dernière copie : '+stamp(week.sourceMaj)+'.':''),true);rendre();});
  }catch(_){if(gen===generation){echec=true;etat('Connexion impossible.'+(week?' Dernière copie : '+stamp(week.sourceMaj)+'.':' Réessayez plus tard.'),true);}}}

 $('precedent').onclick=()=>{monday=C.plus(monday,-7);jours=[];charger();};$('suivant').onclick=()=>{monday=C.plus(monday,7);jours=[];charger();};
 $('semaine').onchange=()=>{if(C.date($('semaine').value)){monday=C.lundi($('semaine').value);jours=[];charger();}};
 $('semaine').onclick=e=>{try{e.target.showPicker&&e.target.showPicker();}catch(_){}};
 ['pole','classe','couverts'].forEach(k=>$(k).onchange=rendre);$('actualiser').onclick=charger;
 window.addEventListener('online',()=>{if(mode==='serveur')charger();});document.addEventListener('visibilitychange',()=>{if(!document.hidden&&mode==='serveur')charger();});
 setInterval(()=>{if(week&&!echec)etatSync(depuisCache||!navigator.onLine);},60000);
 if(navigator.serviceWorker)navigator.serviceWorker.register('./sw.js',{scope:'./'}).catch(()=>{});
 charger();
})();
