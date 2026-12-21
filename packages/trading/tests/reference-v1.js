/*
 * Référence de test : copie LITTÉRALE des fonctions de calcul de copilote-sc.html (v1),
 * extraite mécaniquement (sed) des lignes 252-255, 278-290, 306-350, 352-481, 486-488 et 548-573.
 * Seul ajout : l'enveloppe makeReference(DATA, S, HIST), qui injecte les globales de la page.
 * Ne pas modifier le corps : c'est l'étalon auquel le port TypeScript est comparé.
 * Date.now() est piloté par les tests (vi.setSystemTime).
 */
export function makeReference(DATA, S, HIST) {
const API="https://api.uexcorp.uk/2.0/";
const UEE="United Empire of Earth";
/* Distances entre orbites en gigamètres, relevées sur UEX (terminals_distances) le 5 déc. 2026. Clé "idPetit-idGrand". */
const DIST={"4-59":42,"4-116":23,"4-190":59,"4-325":108,"4-326":3,"4-327":3,"4-328":57,"4-329":29,"4-330":29,"4-331":41,"4-332":26,"4-333":48,"4-334":23,"4-335":23,"4-336":38,"4-337":35,"4-338":16,"4-339":56,"4-340":63,"4-341":44,"4-342":72,"4-343":33,"4-360":17,"4-361":37,"4-394":95,"4-396":120,"4-397":95,"4-401":129,"4-402":120,"4-403":167,"4-404":149,"59-116":32,"59-190":57,"59-325":67,"59-326":40,"59-327":45,"59-328":18,"59-329":48,"59-330":26,"59-331":2,"59-332":19,"59-333":19,"59-334":31,"59-335":33,"59-336":7,"59-337":29,"59-338":27,"59-339":53,"59-340":62,"59-341":35,"59-342":41,"59-343":62,"59-360":34,"59-361":70,"59-394":54,"59-396":99,"59-397":54,"59-401":88,"59-402":80,"59-403":126,"59-404":109,"116-190":38,"116-325":94,"116-326":20,"116-327":26,"116-328":41,"116-329":16,"116-330":35,"116-331":30,"116-332":27,"116-333":29,"116-334":1,"116-335":1,"116-336":26,"116-337":13,"116-338":13,"116-339":34,"116-340":43,"116-341":51,"116-342":51,"116-343":31,"116-360":30,"116-361":39,"116-394":81,"116-396":125,"116-397":81,"116-401":115,"116-402":106,"116-403":153,"116-404":135,"190-325":101,"190-326":57,"190-327":62,"190-328":53,"190-329":33,"190-330":72,"190-331":56,"190-332":62,"190-333":41,"190-334":39,"190-335":38,"190-336":51,"190-337":31,"190-338":51,"190-339":4,"190-340":4,"190-341":87,"190-342":43,"190-343":43,"190-360":68,"190-361":51,"190-394":88,"190-396":132,"190-397":88,"190-401":122,"190-402":113,"190-403":160,"190-404":142,"325-326":105,"325-327":110,"325-328":56,"325-329":107,"325-330":88,"325-331":68,"325-332":84,"325-333":68,"325-334":93,"325-335":95,"325-336":71,"325-337":85,"325-338":92,"325-339":98,"325-340":103,"325-341":88,"325-342":61,"325-343":123,"325-360":99,"325-361":132,"325-394":13,"325-396":32,"325-397":13,"325-401":36,"325-402":36,"325-403":62,"325-404":52,"326-327":6,"326-328":54,"326-329":28,"326-330":28,"326-331":38,"326-332":24,"326-333":45,"326-334":21,"326-335":20,"326-336":36,"326-337":33,"326-338":14,"326-339":54,"326-340":61,"326-341":43,"326-342":69,"326-343":33,"326-360":16,"326-361":38,"326-394":92,"326-396":136,"326-397":92,"326-402":118,"327-328":60,"327-329":30,"327-330":30,"327-331":43,"327-332":28,"327-333":51,"327-334":26,"327-335":25,"327-336":41,"327-337":38,"327-338":19,"327-339":58,"327-340":65,"327-341":45,"327-342":75,"327-343":33,"327-360":18,"327-361":36,"327-394":98,"327-396":121,"327-397":98,"327-401":131,"327-402":123,"327-403":170,"327-404":152,"328-329":54,"328-330":44,"328-331":19,"328-332":37,"328-333":13,"328-334":39,"328-335":42,"328-336":19,"328-337":32,"328-338":41,"328-339":49,"328-340":56,"328-341":52,"328-342":24,"328-343":70,"328-360":51,"328-361":79,"328-394":43,"328-396":87,"328-397":43,"328-402":69,"329-330":50,"329-331":46,"329-332":42,"329-333":42,"329-334":18,"329-335":15,"329-336":42,"329-337":23,"329-338":27,"329-339":30,"329-340":36,"329-341":66,"329-342":59,"329-343":16,"329-360":42,"329-361":25,"329-394":95,"329-396":139,"329-397":95,"329-402":120,"329-404":149,"330-331":26,"330-332":10,"330-333":42,"330-334":35,"330-335":36,"330-336":27,"330-337":42,"330-338":23,"330-339":68,"330-340":76,"330-341":16,"330-342":66,"330-343":59,"330-360":13,"330-361":65,"330-394":76,"330-396":117,"330-397":76,"330-402":101,"331-332":18,"331-333":18,"331-334":29,"331-335":31,"331-336":5,"331-337":27,"331-338":25,"331-339":52,"331-340":60,"331-341":35,"331-342":41,"331-343":61,"331-360":33,"331-361":68,"331-394":56,"331-396":100,"331-397":56,"331-402":81,"332-333":33,"332-334":26,"332-335":28,"332-336":19,"332-337":32,"332-338":15,"332-339":58,"332-340":67,"332-341":25,"332-342":57,"332-343":53,"332-360":15,"332-361":60,"332-394":72,"332-396":116,"332-397":72,"332-402":97,"332-403":144,"332-404":126,"333-334":28,"333-335":30,"333-336":15,"333-337":19,"333-338":32,"333-339":37,"333-340":45,"333-341":53,"333-342":25,"333-343":57,"333-360":46,"333-361":66,"333-394":55,"333-396":99,"333-397":55,"333-402":80,"333-403":127,"334-335":3,"334-336":24,"334-337":12,"334-338":12,"334-339":35,"334-340":43,"334-341":50,"334-342":50,"334-343":32,"334-360":29,"334-361":40,"334-394":80,"334-396":124,"334-397":80,"334-401":114,"334-402":105,"334-403":152,"334-404":134,"335-336":27,"335-337":14,"335-338":14,"335-339":34,"335-340":42,"335-341":52,"335-342":52,"335-343":29,"335-360":30,"335-361":38,"335-394":82,"335-396":127,"335-397":82,"335-402":108,"336-337":22,"336-338":22,"336-339":47,"336-340":56,"336-341":38,"336-342":39,"336-343":56,"336-360":32,"336-361":64,"336-394":58,"336-396":103,"336-397":58,"336-402":84,"336-404":112,"337-338":22,"337-339":26,"337-340":35,"337-341":56,"337-342":38,"337-343":39,"337-360":39,"337-361":48,"337-394":73,"337-396":117,"337-397":73,"337-402":98,"338-339":47,"338-340":55,"338-341":39,"338-342":56,"338-343":38,"338-360":17,"338-361":45,"338-394":80,"338-396":121,"338-397":80,"338-402":105,"338-404":134,"339-340":9,"339-341":83,"339-342":41,"339-343":41,"339-360":64,"339-361":50,"339-394":86,"339-396":130,"339-397":86,"339-401":119,"339-402":111,"339-403":157,"339-404":140,"340-341":91,"340-342":46,"340-343":46,"340-360":72,"340-361":53,"340-394":91,"340-396":135,"340-397":91,"340-401":125,"340-402":116,"340-403":163,"340-404":145,"341-342":75,"341-343":75,"341-360":27,"341-361":80,"341-394":75,"341-396":120,"341-397":75,"341-401":109,"341-402":101,"341-403":147,"341-404":129,"342-343":75,"342-360":70,"342-361":84,"342-394":48,"342-396":92,"342-397":48,"342-401":82,"342-402":73,"342-403":120,"342-404":102,"343-360":49,"343-361":10,"343-394":110,"343-396":152,"343-397":110,"343-401":144,"343-402":136,"343-403":182,"343-404":164,"360-361":53,"360-394":86,"360-397":86,"360-401":120,"360-402":112,"360-403":158,"360-404":140,"361-394":119,"361-396":156,"361-397":120,"361-401":153,"361-402":145,"361-403":191,"361-404":174,"394-396":44,"394-397":0,"394-401":34,"394-402":25,"394-403":72,"394-404":54,"396-397":44,"396-401":49,"396-402":69,"396-403":55,"396-404":70,"397-401":34,"397-402":25,"397-403":72,"397-404":54,"401-402":52,"401-403":96,"401-404":87,"402-403":84,"402-404":52,"403-404":47};
/* Conditions de surface, starcitizen.tools (relevé le 12 déc. 2026). [min °C, max °C, air, dangers] */
const ENV={aberdeen:[170,237,"toxique","chaleur extrême, brume"],arial:[78,171,"toxique","chaleur extrême, brume"],magda:[-80,5,"toxique",""],ita:[-22,-10,"irrespirable",""],
 daymar:[-40,78,"toxique","tempêtes de poussière"],cellin:[-41,0,"toxique","geysers thermiques, nuages corrosifs"],yela:[-43,0,"respirable selon le wiki (garde le casque)","hors-la-loi autour de GrimHEX"],
 hurston:[0,34,"respirable mais pollué",""],clio:[-77,-32,"irrespirable","grand froid"],wala:[-19,-2,"irrespirable",""],lyria:[-20,-4,"irrespirable",""],
 calliope:[-124,-72,"irrespirable","froid extrême, vent, brouillard"],microtech:[-84,10,"respirable","blizzards, hypothermie"],euterpe:[-118,-84,"irrespirable","froid extrême"]};
function envOf(name){const e=ENV[name.split(" ")[0].toLowerCase()]; if(!e) return null;
  const [lo,hi]=e; let gear,cls,lvl;
  if(hi>120){gear="Combinaison chaleur obligatoire (type Pembroke)";cls="p-bad";lvl="Brûlant";}
  else if(lo<-90){gear="Armure grand froid obligatoire (type Novikov)";cls="p-bad";lvl="Glacial";}
  else if(hi>60){gear="Combinaison chaleur conseillée (pics de chaleur)";cls="p-warn";lvl="Chaud par moments";}
  else if(lo<-40){gear="Armure froid conseillée (type Novikov)";cls="p-warn";lvl="Froid";}
  else {gear="Armure normale + casque";cls="p-good";lvl="Facile";}
  return {lo,hi,air:e[2],risk:e[3],gear,cls,lvl};}
function fresh(h){return h<=6?1:Math.max(0.05,Math.exp(-(h-6)/60));}
function sane(v){return (v>0&&v<200000)?v:0;}                 // écarte les saisies aberrantes
function estimate(last,avg,h){                                // stock ou demande estimés prudemment
  last=sane(last);avg=sane(avg);
  const f=fresh(h);
  if(last>0) return f*last+(1-f)*(avg>0?Math.min(last,avg):last*0.5);
  return (1-f)*avg*0.5;
}
function isGate(t){return /gateway/i.test(t.orbit_name||"")||/gateway/i.test(t.nickname||"");}
function riskOf(t){                                           // 0 faible, 1 moyen, 2 élevé
  if(t.star_system_name!=="Stanton") return 2;
  if(t.faction_name!==UEE) return 2;
  return isGate(t)?1:0;
}
function dist(a,b){                                           // entre deux terminaux, en Gm
  if(a.id_orbit===b.id_orbit) return {gm:0,known:true};
  const k=Math.min(a.id_orbit,b.id_orbit)+"-"+Math.max(a.id_orbit,b.id_orbit);
  if(k in DIST) return {gm:DIST[k],known:true};
  return {gm:a.star_system_name===b.star_system_name?45:120,known:false};
}
/* ---------- Modèle de temps (déterministe, en minutes) ----------
   run = kiosque + chargement + départ + quantum + arrivée + déchargement + kiosque
   Constantes calées sur un run réel du journal (Quartz, Shubin SAL-2 -> Pyro Gateway, 12 caisses de 24 : 26 min),
   puis corrigées par S.ktime, recalculé à chaque vente détectée. */
const QSPEED=12;                                               // Gm par minute en quantum
const ARRIVE={city:8,station:5,surface:4}, DEPART={city:6,station:3,surface:4};
function kind(t){return t.city_name?"city":(t.space_station_name||/(-L[1-5]|Gateway.*|Harbor|Point|Tressler|Seraphim|GrimHEX)$/.test(t.nickname||""))?"station":"surface";}
function travelMin(a,b){
  if(a.id===b.id) return {min:0,known:true,gm:0};
  if((a.city_name&&a.city_name===b.city_name)||(a.space_station_name&&a.space_station_name===b.space_station_name)) return {min:3,known:true,gm:0};
  const d=dist(a,b), qt=a.id_orbit===b.id_orbit?3:S.qn?0.5+d.gm/S.qeff:1+(S.spool||7)/60+d.gm/(S.qspeed||QSPEED);
  return {min:DEPART[kind(a)]+qt+ARRIVE[kind(b)]+(a.star_system_name!==b.star_system_name?6:0),known:d.known,gm:d.gm};
}
const legMin=travelMin;
function handleMin(t){return t.is_auto_load?4.5:7;}           // estimation simple pour le suivi en direct
function sizesOf(str){const a=String(str||"").split(",").map(Number).filter(x=>x>0);return a.length?a:[1,2,4,8,16,24,32];}
function boxPlan(qty,buyRow,sellRow,tb,tv,s){                 // caisses utilisables à l'achat ET à la vente ET par le vaisseau
  const lim=Math.min(s.maxbox||32,tb.max_container_size||32,tv.max_container_size||32), sv=new Set(sizesOf(sellRow.container_sizes));
  const sizes=sizesOf(buyRow.container_sizes).filter(x=>x<=lim&&sv.has(x)).sort((a,b)=>b-a);
  if(!sizes.length) return null;
  let left=Math.floor(qty), n=0, secs=0; const parts=[];
  for(const z of sizes){const k=Math.floor(left/z); if(k>0){n+=k;secs+=k*(12+0.6*z);left-=k*z;parts.push(k+" × "+z);}}
  return {n,secs,parts,loaded:Math.floor(qty)-left,big:sizes[0]};
}
function loadMin(t,plan,selling){return 1+(t.is_auto_load?3.5:1.5+plan.secs/60*(selling?0.85:1));}
function effBudget(s){return s.wallet>0?(s.budget>0?Math.min(s.budget,s.wallet):s.wallet):s.budget;}
function priceStats(tid,cid,row,side){                          // moyenne et pire prix connus (historique UEX si chargé)
  const h=(typeof HIST!=="undefined")&&HIST[tid+"|"+cid], a=h&&(side==="sell"?h.ps:h.pbs);
  if(a&&a.length>=3){const av=a.reduce((x,y)=>x+y,0)/a.length;return {av,ext:side==="sell"?Math.min(...a):Math.max(...a),known:true};}
  const last=side==="sell"?row.price_sell:row.price_buy, avg=side==="sell"?row.price_sell_avg:row.price_buy_avg, av=avg>0?avg:last;
  return {av,ext:side==="sell"?Math.min(last,av)*0.94:Math.max(last,av)*1.03,known:false};
}
function prudSell(v,cid,s){const st=priceStats(v.id_terminal,cid,v,"sell"),k=s.kpos==null?0.5:s.kpos;return {p:Math.min(v.price_sell,st.ext+k*(st.av-st.ext)),min:Math.min(st.ext,v.price_sell),av:st.av,known:st.known};}
function prudBuy(b,cid,s){const st=priceStats(b.id_terminal,cid,b,"buy"),k=s.kpos==null?0.5:s.kpos;return {p:Math.max(b.price_buy,st.ext-k*(st.ext-st.av)),max:Math.max(st.ext,b.price_buy),known:st.known};}
function allowed(t,s){
  if(!t||!t.is_available_live) return false;
  const sys=t.star_system_name;
  if(sys==="Pyro"&&s.zone<2) return false;
  if(sys==="Nyx"&&s.zone<1) return false;
  if(sys!=="Stanton"&&sys!=="Nyx"&&sys!=="Pyro") return false;
  if(sys==="Stanton"&&t.faction_name!==UEE&&s.zone<2) return false;
  if(s.gate&&isGate(t)) return false;
  if(s.auto&&!t.is_auto_load) return false;
  return true;
}
function computeRoutes(data,s,nowSec){
  const {prices,terms,comms}=data;
  const posT=s.pos?terms.get(Number(s.pos)):null;
  const byC=new Map();
  for(const p of prices){
    const t=terms.get(p.id_terminal), c=comms.get(p.id_commodity);
    if(!c||c.is_illegal||c.is_temporary||!allowed(t,s)) continue;
    let e=byC.get(p.id_commodity); if(!e){e={buy:[],sell:[]};byC.set(p.id_commodity,e);}
    if(p.price_buy>0) e.buy.push(p);
    if(p.price_sell>0) e.sell.push(p);
  }
  const all=[];
  for(const [cid,e] of byC){
    for(const b of e.buy){
      const tb=terms.get(b.id_terminal), hb=Math.max(0,(nowSec-b.date_modified)/3600);
      const lastStock=sane(b.scu_buy), stock=estimate(b.scu_buy,b.scu_buy_avg,hb);
      const H=histFor(b.id_terminal,cid);
      if(stock<1&&!(H&&H.length)) continue;
      for(const v of e.sell){
        if(v.id_terminal===b.id_terminal||v.price_sell<=b.price_buy) continue;
        const tv=terms.get(v.id_terminal), hv=Math.max(0,(nowSec-v.date_modified)/3600);
        // demande à l'arrivée : niveau de remplissage de l'acheteur (1 vide ... 7 plein) appliqué à sa capacité estimée
        const HV=sellHistFor(v.id_terminal,cid);
        const capEst=Math.max(sane(v.scu_sell),sane(v.scu_sell_avg),HV&&HV.length?Math.max(...HV.map(x=>x[0])):0);
        const demOf=st=>st>0?(capEst>0?capEst*(1-(st-0.5)/7):(st<=4?Infinity:0)):null;
        const demNow=demOf(v.status_sell||0), demKnown=demNow!=null;
        const dem=demKnown&&hv<=24?demNow:Infinity;
        // need : ce que tu voudrais charger si le stock était là
        const bud=effBudget(s), need=Math.floor(Math.min(s.cap,dem,bud>0?bud/b.price_buy:Infinity));
        if(need<1) continue;
        const PS=prudSell(v,cid,s), PB=prudBuy(b,cid,s), unit=PS.p-PB.p;
        if(unit<=0) continue;
        const invest=need*b.price_buy, profit=need*unit, best=need*(v.price_sell-b.price_buy), worst=need*(PS.min-PB.max);
        const risk=Math.max(riskOf(tb),riskOf(tv));
        if(risk===2&&invest>s.riskcap) continue;
        let cs=Math.pow(fresh(hv),0.4)*(demKnown?1:0.85), pSell=null, sN=0, sK=0;   // confiance côté vente
        if(HV&&HV.length){
          const ds=HV.map(x=>demOf(x[1])).filter(x=>x!=null); sN=ds.length;
          if(sN){sK=ds.filter(x=>x>=need).length; const rate=(sK+1)/(sN+2), w=demKnown?Math.exp(-hv/6):0; pSell=demKnown&&demNow>=need?w+(1-w)*rate:(1-w)*rate; cs=pSell;}
        }
        let pFull=null,qE,conf,hN=0,hK=0;
        if(H&&H.length){                                              // historique réel des relevés
          hN=H.length; hK=H.filter(x=>x>=need).length;
          const rate=(hK+1)/(hN+2);
          const hs=H.map(x=>Math.min(need,x)).sort((a,z)=>a-z), lo=hs.slice(0,Math.max(1,Math.ceil(hs.length/2))), fill=lo.reduce((a,x)=>a+x,0)/lo.length;   // prudent : moyenne de la moitié basse des relevés
          const ok=lastStock>=need;
          const w=Math.exp(-hb/6)*(ok?0.5+0.5*Math.min(1,lastStock/(3*need)):1);
          pFull=ok?w+(1-w)*rate:(1-w)*rate;
          qE=w*Math.min(need,lastStock)+(1-w)*fill;
          conf=pFull*cs;
        }else{                                                        // estimation sans historique
          qE=Math.min(need,stock)*Math.max(0.25,Math.pow(fresh(hb),0.5));   // sans historique, un vieux relevé ne vaut pas grand-chose
          const margin=0.6+0.4*Math.min(1,lastStock/(2*need));
          conf=Math.pow(fresh(hb),0.6)*margin*cs*(qE/need);
        }
        if(qE<1) continue;
        const plan=boxPlan(need,b,v,tb,tv,s);
        if(!plan||plan.loaded<1) continue;                            // aucune taille de caisse commune : route impossible
        const K=s.ktime||1, leg=travelMin(tb,tv), app=posT?travelMin(posT,tb):{min:0,known:true};
        const tLoad=loadMin(tb,plan,false)*K, tLeg=leg.min*K, tUnload=loadMin(tv,plan,true)*K, tApp=app.min*K;
        const core=tLoad+tLeg+tUnload, minutes=tApp+core;
        all.push({plan,core,tLoad,tLeg,tUnload,tApp,pSell,sN,sK,cid,name:b.commodity_name,tb,tv,qty:need,qE,unit,invest,profit,risk,conf,cs,pFull,hN,hK,hb,hv,stockSeen:lastStock,demKnown,
                  minutes,distKnown:leg.known&&app.known,fill:need/s.cap,pb:b.price_buy,pv:v.price_sell,best,worst,pvE:PS.p,pvMin:PS.min,pKnown:PS.known,bud,base:cs*qE*unit});
      }
    }
  }
  // plan B : meilleur autre produit au même terminal d'achat
  const bestAt=new Map();
  for(const r of all){
    const k=r.tb.id; let l=bestAt.get(k); if(!l){l=[];bestAt.set(k,l);}
    const i=l.findIndex(x=>x.cid===r.cid);
    if(i<0) l.push(r); else if(r.base>l[i].base) l[i]=r;
  }
  for(const l of bestAt.values()) l.sort((x,y)=>y.base-x.base);
  // meilleur acheteur par couple (produit, terminal d'achat) ; les suivants deviennent des alternatives
  const groups=new Map();
  for(const r of all){
    const k=r.cid+"|"+r.tb.id; let g=groups.get(k); if(!g){g=[];groups.set(k,g);} g.push(r);
  }
  const out=[];
  for(const g of groups.values()){
    g.sort((x,y)=>(y.base/y.minutes)-(x.base/x.minutes));
    const r=g[0];
    r.alts=g.slice(1,3);
    r.planB=(bestAt.get(r.tb.id)||[]).find(x=>x.cid!==r.cid)||null;
    out.push(r);
  }
  const byPair=new Map();                                             // soute mixte : autres produits du même vendeur repris par le même acheteur
  for(const r of all){const k=r.tb.id+"|"+r.tv.id;let g=byPair.get(k);if(!g){g=[];byPair.set(k,g);}g.push(r);}
  for(const g of byPair.values()) g.sort((x,y)=>y.unit*y.cs-x.unit*x.cs);
  for(const r of all){                                                // profit attendu de chaque trajet, soute mixte ou plan B compris
    const pB=(bestAt.get(r.tb.id)||[]).find(x=>x.cid!==r.cid)||null;
    if(!r.planB) r.planB=pB;
    let free=s.cap-r.qE, bud=(r.bud>0?r.bud:Infinity)-r.qE*r.pb, gain=0; const mix=[];
    if(free>=8) for(const o of byPair.get(r.tb.id+"|"+r.tv.id)){
      if(o.cid===r.cid) continue;
      const q=Math.floor(Math.min(free,o.qE,bud/o.pb)); if(q<8) continue;
      free-=q; bud-=q*o.pb; gain+=q*o.unit*o.cs; mix.push({name:o.name,q,pb:o.pb,cid:o.cid});
      if(mix.length>=2||free<8) break;
    }
    if(mix.length){
      r.mix=mix; r.exp=r.base+gain; r.minutes+=2*mix.length*(s.ktime||1); r.fillE=(s.cap-free)/s.cap;
      r.investTot=r.qE*r.pb+mix.reduce((a,m)=>a+m.q*m.pb,0);
      r.conf=Math.max(r.conf,Math.min(0.95,r.fillE*r.cs*0.9*Math.pow(fresh(r.hb),0.25)));   // un relevé d'achat ancien pèse sur la confiance
    }else r.exp=r.base+(1-r.qE/r.qty)*0.5*(pB?pB.base:0);
    r.eph=r.exp/(r.minutes/60); r.roi=r.invest>0?r.exp/(r.investTot||r.invest):0;
  }
  out.all=all;
  return out;
}
const HFRESH=3*3600*1000, HMAX=24*3600*1000;
function histFor(t,c){const h=HIST[t+"|"+c];return h&&Date.now()-h.at<HMAX?h.s:null;}
function sellHistFor(t,c){const h=HIST[t+"|"+c];return h&&h.v&&Date.now()-h.at<HMAX?h.v:null;}
function computePlans(rs,s){
  const all=rs.all||[]; if(!all.length) return [];
  const K=s.ktime||1, posT=s.pos&&DATA?DATA.terms.get(Number(s.pos)):null;
  const E=all.filter(r=>!s.hidelow||r.conf>=0.5).sort((a,b)=>b.exp/b.core-a.exp/a.core).slice(0,160);
  const start=e=>({legs:[e],gaps:[posT?travelMin(posT,e.tb).min*K:0],t:(posT?travelMin(posT,e.tb).min*K:0)+e.core,p:e.exp});
  const rate=c=>c.p/c.t, top=(l,n)=>l.sort((a,b)=>rate(b)-rate(a)).slice(0,n);
  let beam=top(E.map(start),40); const found=[];
  for(let depth=2;depth<=3;depth++){
    const next=[];
    for(const c of beam){
      const last=c.legs[c.legs.length-1];
      for(const e of E){
        if(c.legs.some(l=>l.cid===e.cid&&(l.tb.id===e.tb.id||l.tv.id===e.tv.id))) continue;   // stock ou demande déjà consommés
        const gap=last.tv.id===e.tb.id?0:travelMin(last.tv,e.tb).min*K;
        next.push({legs:c.legs.concat(e),gaps:c.gaps.concat(gap),t:c.t+gap+e.core,p:c.p+e.exp});
      }
    }
    beam=top(next,40); found.push(...beam.slice(0,12));
  }
  const out=[], seen=new Set();
  for(const c of top(found,found.length)){
    const k=c.legs[0].cid+"|"+c.legs[0].tb.id+"|"+c.legs.length;
    if(seen.has(k)) continue; seen.add(k); out.push(c); if(out.length>=5) break;
  }
  return out;
}
  return { DIST, UEE, ENV, envOf, fresh, sane, estimate, isGate, riskOf, dist, QSPEED, ARRIVE, DEPART, kind, travelMin, legMin, handleMin, sizesOf, boxPlan, loadMin, effBudget, priceStats, prudSell, prudBuy, allowed, computeRoutes, histFor, sellHistFor, HMAX, HFRESH, computePlans };
}
