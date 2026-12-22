/* Ilustraciones de la carta (SVG propios, sin imágenes externas): una botella, lata, vaso o taza por producto.
 * forItem(item) devuelve el SVG según categoría y nombre; forMacro(id) el de cada bloque de categoría.
 * Siluetas y colores orientativos por marca, sin logos. */
(function () {
  'use strict';
  var SPRITE = '<symbol id="cana" viewBox="0 0 200 200"><g stroke="#1B2A22" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"><path d="M63 86 L137 86 L129 170 L71 170 Z" fill="#D6A23E"/><path d="M63 86 L60 58 Q53 52 58 44 Q62 34 78 38 Q86 27 102 34 Q118 27 126 38 Q142 35 142 46 Q147 54 140 59 L137 86 Z" fill="#F3F4EE"/><path d="M60 56 L71 170 Q72 180 82 180 L118 180 Q128 180 129 170 L140 56" fill="none"/><path d="M77 104 L81 150" stroke="#F3F4EE" stroke-width="6" fill="none"/><circle cx="108" cy="130" r="3" fill="#F3F4EE" stroke="none"/><circle cx="117" cy="108" r="2.5" fill="#F3F4EE" stroke="none"/></g></symbol><symbol id="botella" viewBox="0 0 200 200"><g stroke="#1B2A22" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"><path d="M91 38 L109 38 L109 84 Q122 98 122 112 L122 172 Q122 184 110 184 L90 184 Q78 184 78 172 L78 112 Q78 98 91 84 Z" fill="#B9832A"/><rect x="88" y="26" width="24" height="12" rx="2" fill="#B3392B"/><rect x="78" y="118" width="44" height="40" fill="#F3F4EE"/><path d="M78 132 H122" stroke="#B3392B" stroke-width="9" fill="none"/><path d="M86 96 L86 108" stroke="#F3F4EE" stroke-width="5" fill="none"/></g></symbol><symbol id="cortado" viewBox="0 0 200 200"><g stroke="#1B2A22" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"><ellipse cx="100" cy="168" rx="68" ry="11" fill="#F3F4EE"/><path d="M62 80 L138 80 L130 154 Q129 162 120 162 L80 162 Q71 162 70 154 Z" fill="#F3F4EE"/><path d="M66.5 118 L133.5 118 L130 154 Q129 162 120 162 L80 162 Q71 162 70 154 Z" fill="#1B2A22"/><path d="M64.5 100 L135.5 100 L133.5 118 L66.5 118 Z" fill="#D6A23E"/><path d="M62 80 L70 154 Q71 162 80 162 L120 162 Q129 162 130 154 L138 80" fill="none"/><path d="M77 128 L79 150" stroke="#F3F4EE" stroke-width="6" fill="none"/><path d="M88 62 Q80 52 88 44 Q96 36 88 26 M112 62 Q104 52 112 44 Q120 36 112 26" fill="none"/></g></symbol><symbol id="taza" viewBox="0 0 200 200"><g stroke="#1B2A22" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"><ellipse cx="100" cy="170" rx="66" ry="10" fill="#F3F4EE"/><path d="M146 102 Q180 98 176 126 Q172 148 140 144" fill="none" stroke-width="13"/><path d="M146 102 Q180 98 176 126 Q172 148 140 144" fill="none" stroke="#F3F4EE" stroke-width="4"/><path d="M54 90 L146 90 Q146 158 100 162 Q54 158 54 90 Z" fill="#F3F4EE"/><ellipse cx="100" cy="90" rx="46" ry="9" fill="#D6A23E"/><path d="M70 112 Q72 138 86 148" stroke="#B3392B" stroke-width="7" fill="none"/><path d="M88 70 Q80 60 88 52 Q96 44 88 34 M112 70 Q104 60 112 52 Q120 44 112 34" fill="none"/></g></symbol><symbol id="lata" viewBox="0 0 200 200"><g stroke="#1B2A22" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"><path d="M70 46 L130 46 L130 168 Q130 180 118 180 L82 180 Q70 180 70 168 Z" fill="#B3392B"/><path d="M70.5 100 Q85 90 100 100 T129.5 100 L129.5 134 Q115 144 100 134 T70.5 134 Z" fill="#F3F4EE"/><ellipse cx="100" cy="46" rx="30" ry="8" fill="#F3F4EE"/><path d="M92 44 H108" fill="none"/><path d="M80 62 L80 86" stroke="#F3F4EE" stroke-width="6" fill="none"/></g></symbol><symbol id="vaso" viewBox="0 0 200 200"><g stroke="#1B2A22" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"><path d="M70 72 L130 72 L126 170 Q126 176 120 176 L80 176 Q74 176 74 170 Z" fill="#1B2A22"/><rect x="80" y="56" width="22" height="22" rx="4" fill="#F3F4EE" transform="rotate(-12 91 67)"/><rect x="102" y="52" width="22" height="22" rx="4" fill="#F3F4EE" transform="rotate(10 113 63)"/><rect x="94" y="108" width="20" height="20" rx="4" fill="#F3F4EE" transform="rotate(8 104 118)"/><path d="M104 14 L96 122" stroke-width="12" fill="none"/><path d="M104 14 L96 122" stroke="#B3392B" stroke-width="5" fill="none"/><path d="M68 44 L74 170 Q74 178 82 178 L118 178 Q126 178 126 170 L132 44" fill="none"/><path d="M120 44 A24 24 0 0 0 168 44 Z" fill="#7E9A6B"/><path d="M128 46 A16 16 0 0 0 160 46 Z" fill="#F3F4EE" stroke-width="3"/></g></symbol><symbol id="licor" viewBox="0 0 200 200"><g stroke="#1B2A22" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"><ellipse cx="100" cy="170" rx="34" ry="8" fill="#F3F4EE"/><path d="M100 122 L100 166" stroke-width="7" fill="none"/><path d="M66 64 L134 64 Q134 118 100 124 Q66 118 66 64 Z" fill="#F3F4EE"/><path d="M69 86 L131 86 Q128 116 100 121 Q72 116 69 86 Z" fill="#D6A23E"/><path d="M66 64 Q66 118 100 124 Q134 118 134 64" fill="none"/><path d="M80 98 Q82 108 90 112" stroke="#F3F4EE" stroke-width="5" fill="none"/></g></symbol><symbol id="zumo" viewBox="0 0 200 200"><g stroke="#1B2A22" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"><path d="M69 82 L131 82 L126 170 Q125 178 117 178 L83 178 Q75 178 74 170 Z" fill="#D6A23E"/><path d="M94 20 L88 130" stroke-width="12" fill="none"/><path d="M94 20 L88 130" stroke="#F3F4EE" stroke-width="5" fill="none"/><path d="M66 56 L74 170 Q75 178 83 178 L117 178 Q125 178 126 170 L134 56" fill="none"/><circle cx="138" cy="60" r="23" fill="#E7B85A"/><circle cx="138" cy="60" r="16" fill="#F3F4EE" stroke-width="3"/><path d="M138 44 V76 M122 60 H154 M127 49 L149 71 M149 49 L127 71" stroke-width="2.5" fill="none"/><path d="M80 100 L83 150" stroke="#F3F4EE" stroke-width="6" fill="none"/></g></symbol><symbol id="coctel" viewBox="0 0 200 200"><g stroke="#1B2A22" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"><ellipse cx="100" cy="172" rx="36" ry="8" fill="#F3F4EE"/><path d="M100 114 L100 168" stroke-width="7" fill="none"/><path d="M126 26 L104 84" fill="none"/><path d="M42 64 L158 64 Q158 112 100 118 Q42 112 42 64 Z" fill="#F3F4EE"/><path d="M48 78 L152 78 Q148 110 100 114 Q52 110 48 78 Z" fill="#B3392B"/><path d="M42 64 Q42 112 100 118 Q158 112 158 64" fill="none"/><circle cx="128" cy="24" r="10" fill="#7E9A6B"/><path d="M60 88 Q64 100 76 106" stroke="#F3F4EE" stroke-width="5" fill="none"/></g></symbol><symbol id="vino" viewBox="0 0 200 200"><g stroke="#1B2A22" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"><ellipse cx="100" cy="174" rx="34" ry="8" fill="#F3F4EE"/><path d="M100 114 L100 170" stroke-width="7" fill="none"/><path d="M66 30 L134 30 Q142 106 100 116 Q58 106 66 30 Z" fill="#F3F4EE"/><path d="M63.5 68 L136.5 68 Q140 106 100 116 Q60 106 63.5 68 Z" fill="#B3392B"/><path d="M66 30 Q58 106 100 116 Q142 106 134 30" fill="none"/><path d="M78 82 Q80 98 90 104" stroke="#F3F4EE" stroke-width="5" fill="none"/></g></symbol><symbol id="cafecopa" viewBox="0 0 200 200"><g stroke="#1B2A22" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"><ellipse cx="100" cy="174" rx="36" ry="8" fill="#F3F4EE"/><path d="M100 118 L100 170" stroke-width="7" fill="none"/><path d="M42 66 L158 66 Q158 114 100 120 Q42 114 42 66 Z" fill="#F3F4EE"/><path d="M47 80 L153 80 Q150 112 100 117 Q50 112 47 80 Z" fill="#1B2A22"/><path d="M47 80 Q60 70 76 76 Q92 68 108 75 Q124 68 138 76 Q148 72 153 80 Z" fill="#D6A23E"/><path d="M136 14 L110 92" stroke-width="12" fill="none"/><path d="M136 14 L110 92" stroke="#B3392B" stroke-width="5" fill="none"/><path d="M42 66 Q42 114 100 120 Q158 114 158 66" fill="none"/><path d="M58 90 Q62 102 74 108" stroke="#F3F4EE" stroke-width="5" fill="none"/></g></symbol>';

/* ilustraciones: simbolos fijos del sprite + botellas por marca y tacitas de cristal generadas */
var CR="#F3F4EE",INK="#1B2A22",RED="#B3392B",OCH="#D6A23E",CLR="#E9EEE4",AMB="#B9832A",DRK="#2A3A31",GRN="#4F7A55";
var W=function(inner,sc){return '<svg viewBox="0 0 200 200" style="transform:scale('+(sc||1)+')" focusable="false">'+inner+'</svg>'};
var U=function(id){return '<use href="#'+id+'"/>'};
var G0='<g stroke="'+INK+'" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">';
var SH={
 ron:{d:"M92 34 L108 34 L108 66 Q128 76 128 98 L128 176 Q128 186 118 186 L82 186 Q72 186 72 176 L72 98 Q72 76 92 66 Z",cap:[90,24,20,10],lab:[72,112,56,46]},
 whisky:{d:"M90 30 L110 30 L110 62 L124 74 Q130 78 130 86 L130 176 Q130 186 120 186 L80 186 Q70 186 70 176 L70 86 Q70 78 76 74 L90 62 Z",cap:[88,20,24,12],lab:[70,104,60,50]},
 ginebra:{d:"M93 22 L107 22 L107 78 Q120 86 120 100 L120 176 Q120 186 110 186 L90 186 Q80 186 80 176 L80 100 Q80 86 93 78 Z",cap:[91,12,18,10],lab:[80,112,40,48]},
 vodka:{d:"M92 28 L108 28 L108 54 Q126 62 126 80 L126 176 Q126 186 116 186 L84 186 Q74 186 74 176 L74 80 Q74 62 92 54 Z",cap:[90,18,20,10],lab:[74,100,52,52]},
 cerveza:{d:"M93 40 L107 40 L107 92 Q124 108 124 130 L124 176 Q124 186 114 186 L86 186 Q76 186 76 176 L76 130 Q76 108 93 92 Z",cap:[90,30,20,10],lab:[76,128,48,40]},
 pet:{d:"M93 26 L107 26 L107 50 Q128 62 128 88 L128 176 Q128 186 118 186 L82 186 Q72 186 72 176 L72 88 Q72 62 93 50 Z",cap:[91,16,18,10],lab:[72,104,56,44]},
 licor:{d:"M90 46 L110 46 L110 70 Q138 84 138 122 L138 172 Q138 186 124 186 L76 186 Q62 186 62 172 L62 122 Q62 84 90 70 Z",cap:[88,36,24,10],lab:[62,116,76,44]}
};
function bottle(shape,liq,lab,acc,cap){
  var s=SH[shape],l=s.lab,c=s.cap;
  return G0+'<path d="'+s.d+'" fill="'+liq+'"/><rect x="'+c[0]+'" y="'+c[1]+'" width="'+c[2]+'" height="'+c[3]+'" rx="2" fill="'+cap+'"/>'+
   '<rect x="'+l[0]+'" y="'+l[1]+'" width="'+l[2]+'" height="'+l[3]+'" fill="'+lab+'"/><path d="M'+l[0]+' '+(l[1]+l[3]/2)+' h'+l[2]+'" stroke="'+acc+'" stroke-width="9" fill="none"/>'+
   '<path d="M'+(l[0]+10)+' '+(l[1]+l[3]+8)+' L'+(l[0]+10)+' 174" stroke="'+CR+'" stroke-width="5" fill="none"/><path d="'+s.d+'" fill="none"/></g>';
}
/* [patron, forma, liquido, etiqueta, franja, tapon] - siluetas y colores orientativos, sin logos */
var BR={
 Ron:[[/barcel/,"ron","#8A4B1E",CR,RED,RED],[/bacard/,"ron",CLR,CR,INK,INK],[/cacique/,"ron","#A5502A",CR,OCH,INK],[/legendario/,"ron","#7A3B16",INK,OCH,OCH],[/brugal/,"ron",AMB,CR,RED,INK],[/arehucas/,"ron","#E0B85C",CR,GRN,GRN]],
 Whisky:[[/jameson/,"whisky",GRN,CR,RED,RED],[/j&b/,"whisky","#EBD9A0",CR,RED,INK],[/cutty/,"whisky","#9DB06B",OCH,INK,INK],[/ballantine/,"whisky","#2F5A44",CR,INK,RED],[/dyc/,"whisky",AMB,CR,RED,RED],[/red label/,"whisky","#C9953A",RED,INK,INK],[/black label/,"whisky","#9A6A28",INK,OCH,INK],[/southern/,"whisky",AMB,INK,OCH,INK],[/jack.*manzana/,"whisky","#A56A2A",INK,"#7E9A6B",INK],[/jack/,"whisky","#A56A2A",INK,CR,INK],[/./,"whisky",AMB,CR,INK,INK]],
 Ginebra:[[/ros[eé]|fresa/,"ginebra","#E3A9A0",CR,RED,RED],[/mango/,"ginebra","#E0A93E",CR,INK,INK],[/larios/,"ginebra",CLR,CR,RED,RED],[/beefeater/,"ginebra",CLR,CR,RED,INK],[/seagram/,"ginebra",GRN,CR,OCH,INK],[/tanqueray/,"ginebra","#2F6A4A",CR,RED,RED],[/bombay/,"ginebra","#4C78A8",CR,OCH,INK],[/brockmans/,"ginebra",DRK,CR,OCH,INK],[/nordes/,"ginebra",CLR,CR,GRN,INK],[/./,"ginebra",CLR,CR,INK,INK]],
 Vodka:[[/eristoff/,"vodka",DRK,CR,RED,RED],[/./,"vodka",CLR,CR,INK,INK]],
 Licores:[[/baileys|sheridan/,"licor","#C9A27A",CR,OCH,INK],[/tía|tia mar/,"licor","#3A2A22",CR,OCH,OCH],[/pachar/,"licor","#9C3A2A",CR,RED,INK],[/frangelico/,"licor","#7A4A2A",CR,INK,INK],[/catalana/,"licor","#E7CB78",CR,RED,INK],[/ponche|disaronno/,"licor",AMB,CR,INK,INK],[/martini rosso/,"vodka","#8C2F2A",CR,INK,INK],[/martini/,"vodka","#E8D08A",CR,RED,INK],[/./,"licor",AMB,CR,INK,INK]]
};
function spirit(sub,n){
  if(/an[ií]s/.test(n)) return W(U("licor"));
  var L=BR[sub]||BR.Licores;
  for(var i=0;i<L.length;i++) if(L[i][0].test(n)){var b=L[i];return W(bottle(b[1],b[2],b[3],b[4],b[5]))}
}
function tea(col){
  return G0+'<ellipse cx="100" cy="172" rx="64" ry="9" fill="'+CR+'"/><path d="M144 100 Q174 98 170 122 Q166 142 140 140" fill="none"/>'+
  '<path d="M56 88 L144 88 Q144 152 100 158 Q56 152 56 88 Z" fill="#EEF3EE"/><path d="M59 90 L141 90 Q140 148 100 154 Q60 148 59 90 Z" fill="'+col+'"/>'+
  '<ellipse cx="100" cy="88" rx="44" ry="8" fill="'+col+'"/><path d="M56 88 Q56 152 100 158 Q144 152 144 88" fill="none"/>'+
  '<path d="M68 104 Q70 130 82 142" stroke="'+CR+'" stroke-width="5" fill="none"/>'+
  '<path d="M110 90 Q120 70 128 54" fill="none" stroke-width="3"/><rect x="121" y="38" width="17" height="17" fill="'+CR+'" transform="rotate(10 129 46)"/><path d="M125 46 h9" stroke="'+RED+'" stroke-width="4" fill="none" transform="rotate(10 129 46)"/>'+
  '<path d="M76 72 Q68 62 76 54 Q84 46 76 36 M94 72 Q86 62 94 54 Q102 46 94 36" fill="none"/></g>';
}
function teaColor(n,sub){
  if(sub==="Chai") return AMB;
  if(/rojo|ichigo|china|matrioska|aloha|rooibos|kalahari|cinque/.test(n)) return "#A33A2A";
  if(/verde|tuareg|java|matcha|mare|moai|fortunella/.test(n)) return "#9BB06A";
  if(/negro|five|taj|mokana|inuk/.test(n)) return "#7A4420";
  return OCH;
}
/* refrescos: lata o botella por marca, brick de batido, zumo en vaso y te frio en jarrita con asa */
function canS(body,band){
  return G0+'<path d="M70 46 L130 46 L130 168 Q130 180 118 180 L82 180 Q70 180 70 168 Z" fill="'+body+'"/>'+
   '<path d="M70.5 100 Q85 90 100 100 T129.5 100 L129.5 134 Q115 144 100 134 T70.5 134 Z" fill="'+band+'"/>'+
   '<ellipse cx="100" cy="46" rx="30" ry="8" fill="'+CR+'"/><path d="M92 44 H108" fill="none"/><path d="M80 62 L80 86" stroke="'+CR+'" stroke-width="6" fill="none"/></g>';
}
var RF=[
 [/zero zero/,"can",INK,CR],[/coca cola zero/,"can",INK,RED],[/coca/,"can",RED,CR],
 [/fanta nar/,"can","#E8841A",CR],[/fanta lim/,"can","#E3C33A",CR],
 [/t[oó]nica zero/,"can","#2F4A44",CR],[/t[oó]nica/,"can","#7FA6A0",CR],
 [/aquarius.*nar/,"pet","#E8841A","#4C78A8",CR,"#4C78A8"],[/aquarius.*lim/,"pet","#E3C33A","#4C78A8",CR,"#4C78A8"],[/aquarius/,"pet","#D9606A","#4C78A8",CR,"#4C78A8"],
 [/nestea.*frutos/,"pet","#A33A2A",CR,RED,RED],[/nestea.*melocot/,"pet","#EDB070",CR,RED,RED],[/nestea/,"pet","#E3C33A",CR,RED,RED],
 [/fuzetea.*maracuy/,"pet","#E8A030",CR,GRN,GRN],[/fuzetea.*menta/,"pet","#9BB06A",CR,GRN,GRN],[/fuzetea/,"pet","#E3C33A",CR,GRN,GRN],
 [/bitterkas/,"can","#8A2F2A",CR],[/royal/,"can","#6A3A6A",CR],[/camale/,"can","#4C8A5A",CR],[/energ.*pi/,"can","#E7CB78",INK],[/energ.*mango/,"can","#E8841A",INK],[/./,"can",RED,CR]
];
function refresco(n){
  for(var i=0;i<RF.length;i++) if(RF[i][0].test(n)){var r=RF[i];return r[1]==="can"?W(canS(r[2],r[3])):W(bottle("pet",r[2],r[3],r[4],r[5]))}
}
function brick(col){
  return G0+'<path d="M72 66 L128 66 L128 180 L72 180 Z" fill="'+col+'"/><path d="M72 66 L84 40 L116 40 L128 66 Z" fill="'+CR+'"/>'+
   '<rect x="72" y="100" width="56" height="44" fill="'+CR+'"/><path d="M72 122 h56" stroke="'+RED+'" stroke-width="9" fill="none"/><path d="M84 40 L116 40" fill="none"/></g>';
}
function zumoG(col,sl){
  return G0+'<path d="M69 82 L131 82 L126 170 Q125 178 117 178 L83 178 Q75 178 74 170 Z" fill="'+col+'"/>'+
   '<path d="M94 20 L88 130" stroke-width="12" fill="none"/><path d="M94 20 L88 130" stroke="'+CR+'" stroke-width="5" fill="none"/>'+
   '<path d="M66 56 L74 170 Q75 178 83 178 L117 178 Q125 178 126 170 L134 56" fill="none"/>'+
   '<circle cx="138" cy="60" r="23" fill="'+sl+'"/><circle cx="138" cy="60" r="16" fill="'+CR+'" stroke-width="3"/>'+
   '<path d="M138 44 V76 M122 60 H154 M127 49 L149 71 M149 49 L127 71" stroke-width="2.5" fill="none"/><path d="M80 100 L83 150" stroke="'+CR+'" stroke-width="6" fill="none"/></g>';
}
function zumoArt(n){
  if(/puleva/.test(n)) return W(brick(/choco/.test(n)?"#7A4A2A":/vainilla/.test(n)?"#E7CB78":/fresa/.test(n)?"#E3A9A0":"#C9A27A"));
  var c=/naranja/.test(n)?["#E8841A","#F0A844"]:/melocot/.test(n)?["#EDB070","#F2C98F"]:/pi[ñn]a/.test(n)?["#E7CB58","#F0DC8A"]:[OCH,"#E7B85A"];
  return W(zumoG(c[0],c[1]));
}
function jarra(col,sl){
  return G0+'<path d="M130 74 Q174 70 170 112 Q166 150 128 146" fill="none" stroke-width="14"/><path d="M130 74 Q174 70 170 112 Q166 150 128 146" fill="none" stroke="'+CR+'" stroke-width="4"/>'+
   '<path d="M62 46 L134 46 L129 168 Q128 180 118 180 L82 180 Q72 180 71 168 Z" fill="#EEF3EE"/>'+
   '<path d="M65 70 L131 70 L129 168 Q128 180 118 180 L82 180 Q72 180 71 168 Z" fill="'+col+'"/>'+
   '<rect x="76" y="58" width="22" height="22" rx="4" fill="'+CR+'" transform="rotate(-10 87 69)"/><rect x="102" y="54" width="22" height="22" rx="4" fill="'+CR+'" transform="rotate(12 113 65)"/>'+
   '<rect x="90" y="110" width="20" height="20" rx="4" fill="'+CR+'" transform="rotate(6 100 120)"/>'+
   '<path d="M62 46 L71 168 Q72 180 82 180 L118 180 Q128 180 129 168 L134 46" fill="none"/>'+
   '<circle cx="62" cy="48" r="17" fill="'+sl+'"/><circle cx="62" cy="48" r="11" fill="'+CR+'" stroke-width="3"/><path d="M62 37 V59 M51 48 H73" stroke-width="2.5" fill="none"/>'+
   '<path d="M78 128 L80 160" stroke="'+CR+'" stroke-width="6" fill="none"/></g>';
}
function teaFrio(n){
  var c=/mojito/.test(n)?["#9BB06A","#7E9A6B"]:/pi[ñn]a/.test(n)?["#E7CB58","#E0A93E"]:/guaran/.test(n)?["#A5502A","#C9953A"]:/lim[oó]n/.test(n)?["#E3C33A","#E3C33A"]:
    /melocot/.test(n)?["#EDB070","#E8841A"]:/frutos/.test(n)?["#A33A2A",RED]:/mora/.test(n)?["#6A3A6A","#8A5A8A"]:/cereza/.test(n)?["#8C2F2A",RED]:/pera/.test(n)?["#C9C46A","#9DB06B"]:/maracuy/.test(n)?["#E8A030","#E7B85A"]:[OCH,"#E7B85A"];
  return W(jarra(c[0],c[1]));
}
/* cervezas: vaso segun medida (caña, copa, pinta, tanque) y botella por marca */
function beerG(kind,col){
  if(kind==="copa") return G0+'<ellipse cx="100" cy="172" rx="34" ry="8" fill="'+CR+'"/><path d="M100 128 L100 168" stroke-width="7" fill="none"/>'+
    '<path d="M58 54 Q54 120 100 128 Q146 120 142 54 Z" fill="'+col+'"/><path d="M58 54 Q58 40 76 42 Q86 30 102 36 Q118 30 126 42 Q142 40 142 54 Z" fill="'+CR+'"/>'+
    '<path d="M58 54 Q54 120 100 128 Q146 120 142 54" fill="none"/><path d="M70 78 Q72 104 86 114" stroke="'+CR+'" stroke-width="5" fill="none"/></g>';
  if(kind==="tanque") return G0+'<path d="M136 72 Q178 66 174 112 Q170 152 134 148" fill="none" stroke-width="14"/><path d="M136 72 Q178 66 174 112 Q170 152 134 148" fill="none" stroke="'+CR+'" stroke-width="4"/>'+
    '<path d="M60 78 L136 78 L132 176 Q131 186 120 186 L76 186 Q65 186 64 176 Z" fill="'+col+'"/>'+
    '<path d="M60 78 L57 50 Q50 44 56 36 Q62 24 80 28 Q90 18 106 24 Q124 18 132 30 Q146 32 142 44 Q148 52 140 56 L136 78 Z" fill="'+CR+'"/>'+
    '<path d="M57 50 L64 176 Q65 186 76 186 L120 186 Q131 186 132 176 L140 56" fill="none"/><path d="M74 100 L77 160" stroke="'+CR+'" stroke-width="6" fill="none"/></g>';
  if(kind==="pinta") return G0+'<path d="M62.4 74 L137.6 74 L129 174 Q128 184 118 184 L82 184 Q72 184 71 174 Z" fill="'+col+'"/>'+
    '<path d="M62.4 74 L60 48 Q54 42 60 36 Q68 26 84 30 Q94 22 110 28 Q126 24 134 32 Q146 34 142 44 Q146 50 140 54 L137.6 74 Z" fill="'+CR+'"/>'+
    '<path d="M60 46 L71 174 Q72 184 82 184 L118 184 Q128 184 129 174 L140 46" fill="none"/><path d="M76 96 L80 156" stroke="'+CR+'" stroke-width="6" fill="none"/></g>';
  return G0+'<path d="M63 86 L137 86 L129 170 L71 170 Z" fill="'+col+'"/>'+
    '<path d="M63 86 L60 58 Q53 52 58 44 Q62 34 78 38 Q86 27 102 34 Q118 27 126 38 Q142 35 142 46 Q147 54 140 59 L137 86 Z" fill="'+CR+'"/>'+
    '<path d="M60 56 L71 170 Q72 180 82 180 L118 180 Q128 180 129 170 L140 56" fill="none"/><path d="M77 104 L81 150" stroke="'+CR+'" stroke-width="6" fill="none"/></g>';
}
var BB=[
 [/mahou/,"#C9953A",RED,CR,RED],[/alhambra especial/,AMB,CR,GRN,GRN],[/alhambra verde/,GRN,CR,OCH,OCH],[/alhambra roja/,"#8A3A1A",CR,RED,RED],
 [/cruzcampo/,AMB,"#E3C33A","#2F6A4A","#2F6A4A"],[/san miguel/,AMB,CR,"#4C78A8","#4C78A8"],[/radler/,"#E3C33A",CR,"#7E9A6B","#7E9A6B"],
 [/tostada/,"#8A4B1E",CR,INK,INK],[/0,0|sin alcohol/,"#D6B04A",CR,INK,INK],[/coronita.*0,0/,"#EAD08A",CR,GRN,GRN],[/coronita/,"#EAD08A",CR,OCH,OCH],
 [/kopparberg/,"#D9606A",CR,"#7E9A6B",INK],[/salito.*azul/,"#4C78A8",CR,INK,INK],[/salito.*rosa/,"#E3A9A0",CR,INK,INK],[/salito.*mojito/,"#9BB06A",CR,INK,INK],[/./,AMB,CR,INK,INK]
];
function cervezaArt(n){
  var m=/^(caña|copa|pinta|tanque)/.exec(n);
  if(m){var k=m[1]==="caña"?"cana":m[1];return W(beerG(k,/roja/.test(n)?"#9A4A1E":OCH),k==="cana"?.8:k==="tanque"?1.04:1)}
  for(var i=0;i<BB.length;i++) if(BB[i][0].test(n)){var b=BB[i];return W(bottle("cerveza",b[1],b[2],b[3],b[4]))}
}
function scaleFor(name){var n=name.toLowerCase();return /^caña/.test(n)?.8:/^copa alh/.test(n)?.9:/^tanque/.test(n)?1.12:1}

  /* dulces: magdalena con cereza */
  SPRITE += '<symbol id="dulce" viewBox="0 0 200 200"><g stroke="#1B2A22" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">' +
    '<ellipse cx="100" cy="174" rx="64" ry="9" fill="#F3F4EE"/>' +
    '<path d="M64 112 L136 112 L126 164 Q125 168 120 168 L80 168 Q75 168 74 164 Z" fill="#B3392B"/>' +
    '<path d="M84 114 L88 166 M100 114 L100 167 M116 114 L112 166" stroke="#F3F4EE" stroke-width="3" fill="none"/>' +
    '<path d="M58 114 Q52 94 78 92 L122 92 Q148 94 142 114 Z" fill="#D6A23E"/>' +
    '<path d="M66 94 Q62 76 88 74 L112 74 Q138 76 134 94 Z" fill="#F3F4EE"/>' +
    '<path d="M82 76 Q80 58 100 56 Q120 58 118 76 Z" fill="#F3F4EE"/>' +
    '<path d="M100 48 Q104 36 112 32" fill="none" stroke-width="3"/><circle cx="100" cy="50" r="9" fill="#B3392B"/>' +
    '</g></symbol>';

  /* crepe, gofre y tortitas */
  SPRITE += '<symbol id="gofre" viewBox="0 0 200 200"><g stroke="#1B2A22" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"><g transform="rotate(-10 100 100)"><rect x="36" y="36" width="128" height="128" rx="18" fill="#D6A23E"/><rect x="50" y="50" width="28" height="28" rx="5" fill="#B9832A" stroke-width="4"/><rect x="86" y="50" width="28" height="28" rx="5" fill="#B9832A" stroke-width="4"/><rect x="122" y="50" width="28" height="28" rx="5" fill="#B9832A" stroke-width="4"/><rect x="50" y="86" width="28" height="28" rx="5" fill="#B9832A" stroke-width="4"/><rect x="86" y="86" width="28" height="28" rx="5" fill="#B9832A" stroke-width="4"/><rect x="122" y="86" width="28" height="28" rx="5" fill="#B9832A" stroke-width="4"/><rect x="50" y="122" width="28" height="28" rx="5" fill="#B9832A" stroke-width="4"/><rect x="86" y="122" width="28" height="28" rx="5" fill="#B9832A" stroke-width="4"/><rect x="122" y="122" width="28" height="28" rx="5" fill="#B9832A" stroke-width="4"/></g><path d="M46 62 Q62 34 96 42 Q132 26 150 56 Q168 74 146 86 Q140 112 128 90 Q112 78 100 94 Q92 128 80 96 Q68 80 56 92 Q34 86 46 62 Z" fill="#5A3420"/></g></symbol>';
  SPRITE += '<symbol id="crepe" viewBox="0 0 200 200"><g stroke="#1B2A22" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"><ellipse cx="100" cy="166" rx="84" ry="16" fill="#F3F4EE"/><path d="M22 150 L104 30 Q176 62 180 150 Q104 180 22 150 Z" fill="#E7B85A"/><path d="M104 30 Q112 108 62 162" fill="none"/><path d="M62 98 Q84 114 98 92 Q112 72 130 98 Q144 120 164 104" stroke="#5A3420" stroke-width="11" fill="none"/><circle cx="112" cy="62" r="13" fill="#B3392B"/></g></symbol>';
  SPRITE += '<symbol id="tortitas" viewBox="0 0 200 200"><g stroke="#1B2A22" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"><ellipse cx="100" cy="164" rx="82" ry="15" fill="#F3F4EE"/><path d="M38 140 v12 a62 17 0 0 0 124 0 v-12" fill="#C98E35"/><ellipse cx="100" cy="140" rx="62" ry="17" fill="#E7B85A"/><path d="M38 115 v12 a62 17 0 0 0 124 0 v-12" fill="#C98E35"/><ellipse cx="100" cy="115" rx="62" ry="17" fill="#E7B85A"/><path d="M38 90 v12 a62 17 0 0 0 124 0 v-12" fill="#C98E35"/><ellipse cx="100" cy="90" rx="62" ry="17" fill="#E7B85A"/><path d="M62 84 Q100 68 140 84 Q148 94 134 96 L134 120 Q126 130 120 118 L120 101 Q100 108 82 101 L82 111 Q74 122 68 110 L68 96 Q52 90 62 84 Z" fill="#5A3420"/><circle cx="102" cy="68" r="13" fill="#B3392B"/></g></symbol>';

  function norm(s) { return String(s == null ? '' : s).trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }

  /* categoría de la hoja -> dibujo */
  function forItem(it) {
    var cat = norm(it.category), n = String(it.name || '').toLowerCase();
    if (cat === 'cerveza' || cat === 'cervezas') return cervezaArt(n);
    if (cat === 'cafes' || cat === 'cafe') return W(U(/coctelera/.test(n) ? 'cafecopa' : /hielo/.test(n) ? 'cortado' : 'taza'));
    if (cat === 'chai') return W(tea(teaColor(n, 'Chai')));
    if (cat === 'infusiones' || cat === 'te' || cat === 'tes') return W(tea(teaColor(n, 'Infusiones')));
    if (cat === 'refrescos') return refresco(n);
    if (cat === 'batidos y zumos' || cat === 'zumos') return zumoArt(n);
    if (cat === 'te frio') return teaFrio(n);
    var spirits = { ron: 'Ron', whisky: 'Whisky', ginebra: 'Ginebra', vodka: 'Vodka', licores: 'Licores', licor: 'Licores' };
    if (spirits[cat]) return spirit(spirits[cat], n);
    var dulce = /^(crepe|gofre|tortita)/.exec(norm(n));
    if (cat === 'dulces' && dulce) return W(U(dulce[1] === 'tortita' ? 'tortitas' : dulce[1]));
    if (cat === 'dulces' || cat === 'dulce' || cat === 'postres') return W(U('dulce'));
    if (cat === 'vinos' || cat === 'vino') return W(U('vino'));
    if (cat === 'cocteles' || cat === 'coctel del dia' || cat === 'coctel') return W(U('coctel'));
    return W(U('vaso'));
  }
  var HOME = {
    cafes: function () { return W(tea(OCH)); },
    cervezas: function () { return W(beerG('cana', OCH), 0.9); },
    refrescos: function () { return W(U('lata')); },
    copas: function () { return W(bottle('ron', '#8A4B1E', CR, RED, RED)); },
    cocteles: function () { return W(U('coctel')); },
    dulces: function () { return W(U('dulce')); }
  };
  function forMacro(id) { return (HOME[id] || function () { return W(U('vaso')); })(); }

  function mountSprite() {
    if (document.getElementById('ilus-sprite')) return;
    var d = document.createElement('div');
    d.id = 'ilus-sprite'; d.setAttribute('aria-hidden', 'true'); d.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
    d.innerHTML = '<svg width="0" height="0" focusable="false"><defs>' + SPRITE + '</defs></svg>';
    document.body.insertBefore(d, document.body.firstChild);
  }
  if (document.body) mountSprite(); else document.addEventListener('DOMContentLoaded', mountSprite);
  window.Ilus = { forItem: forItem, forMacro: forMacro };
})();
