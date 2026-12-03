import { GS, riding } from "../core/state";
import { $ } from "../ui/dom";
import { P } from "../config/params";
import { djHint, drawHint, ghostAt } from "../game/airLesson";
import { drawTutorial, tutCam, tutHint } from "../game/tutorial";
import { avail, held, resolve, targetOf } from "../game/movement";
import { zoom } from "./camera";
import { ctx } from "./canvas";
import { curSkin, paintCube } from "./skins";
import { drawPath, paintTile } from "./paint";
import { drawBursts } from "./burst";
import { cubeHidden, dipY, drawOver, drawScreen, drawUnder, shakeWorld } from "./feel";
import { allBest } from "../storage/save";
import { syncPad } from "../ui/pad";
import { danger, darkness } from "../world/difficulty";
import { BE } from "../entities/beasts";
import { t } from "../i18n";
import { deathY, waysUp } from "../world/grid";
import { cooling, isElev } from "../world/tiles";
import type { Plat } from "../core/types";

// DRAW — the camera window and every frame of the world, then the HUD numbers.
let ghostFrom: Plat | null | undefined=null;
let ghostT0=0;
let trailAt=0;
export function draw(){
  // camera window: the cube may move freely inside a box at the centre of frame.
  // the camera only moves when the cube would leave it, and then only by enough to
  // keep it on the edge — so a jump arc that fits inside the box moves nothing.
  var z=zoom();                                  // box sizes stay the same share of the screen
  var halfH=GS.H*P.boxY/z, halfW=GS.W*P.boxX/z;
  var dy=GS.pl.y-GS.camY, tgtY=GS.camY;
  if(dy>halfH) tgtY=GS.pl.y-halfH;
  else if(dy<-halfH) tgtY=GS.pl.y+halfH;

  var falling = !GS.pl.ground && !riding() && !GS.rocket && GS.pl.vy<0;
  if(falling) tgtY -= Math.min(GS.H*0.3/z, -GS.pl.vy*P.look);

  var tgtX=GS.camX, dx=GS.pl.x-GS.camX;
  if(!P.camX) tgtX=0;
  else if(dx>halfW) tgtX=GS.pl.x-halfW;
  else if(dx<-halfW) tgtX=GS.pl.x+halfW;

  var tc=tutCam(); if(tc){ tgtX=tc.x; tgtY=tc.y; }  // the tutorial frames each little level whole
  var k = 1-Math.pow(1-P.camLerp, GS.fdt*60);       // damping, frame-rate independent
  GS.camY+=(tgtY-GS.camY)*k; GS.camX+=(tgtX-GS.camX)*k;
  var sx=function(x: number){return GS.W*0.5+(x-GS.camX);},
      sy=function(y: number){return GS.H*P.camPos-(y-GS.camY);};

  var g=ctx.createLinearGradient(0,0,0,GS.H);
  g.addColorStop(0,"#121a2b"); g.addColorStop(1,"#0a0d13");
  ctx.fillStyle=g; ctx.fillRect(0,0,GS.W,GS.H);

  // the world is drawn zoomed around the cube's framing point; the HUD is not
  ctx.save();
  ctx.translate(GS.W*0.5,GS.H*P.camPos); ctx.scale(z,z); ctx.translate(-GS.W*0.5,-GS.H*P.camPos);
  shakeWorld();

  ctx.strokeStyle="rgba(255,255,255,.035)"; ctx.lineWidth=1;
  var gs=P.stepY*5, y0=Math.floor((GS.camY-2*GS.H)/gs)*gs;
  for(var yy=y0; yy<GS.camY+2*GS.H; yy+=gs){
    var Y=sy(yy); ctx.beginPath(); ctx.moveTo(-GS.W,Y); ctx.lineTo(2*GS.W,Y); ctx.stroke();
  }

  if(P.showLine){
    var dl=sy(deathY());
    if(dl>-20&&dl<GS.H+20){
      ctx.strokeStyle="rgba(255,107,107,.55)"; ctx.setLineDash([8,7]); ctx.lineWidth=2;
      ctx.beginPath(); ctx.moveTo(-GS.W,dl); ctx.lineTo(2*GS.W,dl); ctx.stroke(); ctx.setLineDash([]);
    }
  }

  var sk=curSkin();
  if(sk.paint) drawPath(sk.paint,sx,sy);           // Robot's wires, Galaxy's constellation: under the tiles

  for(var i=0;i<GS.plats.length;i++){
    var q=GS.plats[i];
    var isLift = GS.ride && GS.ride.lift===q;
    var Y=sy(isLift?GS.ride!.y:q.y)+dipY(q), X=sx(q.x);
    if(Y<-GS.H||Y>2*GS.H||X<-GS.W||X>2*GS.W) continue;
    if(q.frag && q.fuse!==undefined && P.juice){     // about to go: it shudders harder and harder
      var fz=1-Math.max(0,(q.fuse-GS.gt)/(P.breakMs/1000));
      X+=Math.sin(GS.gt*75)*(1+2.5*fz);
    }
    var fork = P.junc && waysUp(q)>1;
    var elev=isElev(q);
    if(elev){
      ctx.fillStyle = isLift ? "rgba(240,140,220,.98)"
                   : (cooling(q) ? "rgba(150,96,136,.6)" : "rgba(214,107,190,.9)");
    }else if(q.spr){
      ctx.fillStyle = q.v?"rgba(164,222,96,.95)":"rgba(140,196,82,.75)";
    }else if(q.rat){
      ctx.fillStyle = q.v?"rgba(96,200,210,.92)":"rgba(80,168,178,.7)";
    }else if(q.dn){
      ctx.fillStyle = q.v?"rgba(150,118,240,.92)":"rgba(126,98,206,.72)";
    }else if(q.spk){
      ctx.fillStyle = "rgba(150,160,178,.9)";
    }else if(q.frag){
      var blink = q.fuse!==undefined && Math.sin(GS.gt*55)>0;
      ctx.fillStyle = blink ? "rgba(255,210,190,.95)"
                   : (q.hits!>=1 ? "rgba(214,124,94,.95)" : "rgba(201,166,122,.85)");
    }else{
      ctx.fillStyle = fork ? (q.v?"rgba(255,209,102,.95)":"rgba(255,209,102,.6)")
                           : (q.v?"rgba(90,209,168,.9)":"rgba(120,136,170,.55)");
    }
    var plain = !elev && !q.spr && !q.rat && !q.dn && !q.spk && !q.frag;
    if(sk.paint && plain && q.v && !fork) paintTile(sk.paint,q,X,Y);   // the skin's own paint
    else { rr(X-P.platW/2,Y,P.platW,P.platH,4); ctx.fill(); }
    if(q.frag && q.hits!>=1){                       // crack across the tile
      ctx.strokeStyle="rgba(40,20,14,.8)"; ctx.lineWidth=1.6;
      ctx.beginPath();
      ctx.moveTo(X-P.platW*0.26,Y);
      ctx.lineTo(X-P.platW*0.08,Y+P.platH*0.62);
      ctx.lineTo(X+P.platW*0.10,Y+P.platH*0.28);
      ctx.lineTo(X+P.platW*0.28,Y+P.platH);
      if(q.fuse!==undefined){                      // lit: the crack spreads
        ctx.moveTo(X-P.platW*0.08,Y+P.platH*0.62); ctx.lineTo(X-P.platW*0.34,Y+P.platH);
        ctx.moveTo(X+P.platW*0.10,Y+P.platH*0.28); ctx.lineTo(X+P.platW*0.40,Y+P.platH*0.1);
      }
      ctx.stroke();
    }
    if(q.frag && fork){ ctx.strokeStyle="rgba(255,209,102,.9)"; ctx.lineWidth=1.5;
      rr(X-P.platW/2,Y,P.platW,P.platH,4); ctx.stroke(); }
    if(q.spk){                        // spikes: ease up/down, red-tipped when deadly
      var up2 = GS.gt<q.spUntil! ? 1 : 0;
      q.spA = q.spA! + (up2-q.spA!)*Math.min(1, GS.fdt*(up2?22:9));
      var n5=5, sw=P.platW/n5, sh=2+q.spA*P.platH*1.5;
      ctx.fillStyle = q.spA>0.5 ? "rgba(240,96,96,.95)" : "rgba(70,78,92,.95)";
      for(var si=0;si<n5;si++){
        var bx=X-P.platW/2+si*sw;
        ctx.beginPath();
        ctx.moveTo(bx+1,Y); ctx.lineTo(bx+sw/2,Y-sh); ctx.lineTo(bx+sw-1,Y);
        ctx.closePath(); ctx.fill();
      }
    }
    if(q.shd || q.rkt) drawPickup(q, X, Y);
    if(q.spr || q.rat || q.dn){       // spring: double chevron. ratchet / down-only: arrow + bar
      ctx.fillStyle="rgba(10,24,20,.72)";
      var ay=Y+P.platH*0.5, ah2=P.platH*0.3, aw2=P.platH*0.46;
      var arrow=function(cx: number,cy2: number,dir: number){
        ctx.beginPath(); ctx.moveTo(cx,cy2-dir*ah2);
        ctx.lineTo(cx-aw2,cy2+dir*ah2*0.7); ctx.lineTo(cx+aw2,cy2+dir*ah2*0.7);
        ctx.closePath(); ctx.fill();
      };
      if(q.spr){ arrow(X-aw2*1.7,ay,1); arrow(X+aw2*1.7,ay,1); }
      else if(q.rat){ arrow(X,ay-P.platH*0.12,1); ctx.fillRect(X-aw2*1.5,ay+P.platH*0.26,aw2*3,1.6); }
      else { arrow(X,ay+P.platH*0.12,-1); ctx.fillRect(X-aw2*1.5,ay-P.platH*0.36,aw2*3,1.6); }
    }
    if(elev){                                    // chevrons: both ways, or the one it chose
      var up = isLift ? (GS.ride!.to>GS.ride!.from) : null;
      ctx.fillStyle="rgba(28,8,24,.8)";
      var cy=Y+P.platH*0.5, ah=P.platH*0.34, aw=P.platH*0.5;
      var tri=function(cx: number,dir: number){
        ctx.beginPath();
        ctx.moveTo(cx,cy-dir*ah); ctx.lineTo(cx-aw,cy+dir*ah*0.7); ctx.lineTo(cx+aw,cy+dir*ah*0.7);
        ctx.closePath(); ctx.fill();
      };
      if(up===null){ tri(X-aw*1.6,1); tri(X+aw*1.6,-1); }
      else tri(X, up?1:-1);
    }
    if(q===GS.pl.p){ ctx.strokeStyle="rgba(255,255,255,.5)"; ctx.lineWidth=1.5;
      rr(X-P.platW/2,Y,P.platW,P.platH,4); ctx.stroke(); }
  }

  if(P.preview && GS.pl.ground && GS.state==="play"){
    if(P.four){
      var ds=[[-1,1],[1,1],[-1,0],[1,0]];
      for(var k=0;k<4;k++){
        var kd=ds[k][0], ku=ds[k][1]===1;
        var q2=avail(GS.pl.p,kd,ku);
        if(!q2) continue;
        var far = GS.pl.boost && q2===targetOf(GS.pl.p,kd,ku,2);
        ctx.strokeStyle = (q2.spk && GS.gt<q2.spUntil!) ? "rgba(240,96,96,.85)"
                        : q2.back ? "rgba(255,206,120,.6)"
                        : q2.hole ? "rgba(255,140,120,.55)"
                        : far ? "rgba(164,222,96,.8)"
                        : (ku ? "rgba(90,209,168,.45)" : "rgba(154,107,255,.45)");
        ctx.lineWidth = far?2.5:2;
        if(q2.hole) ctx.setLineDash([5,4]);           // a gap: you'll need the air jump
        rr(sx(q2.x)-P.platW/2-2,sy(q2.y)-2,P.platW+4,P.platH+4,5); ctx.stroke();
        ctx.setLineDash([]);
      }
    }else if(held["-1"]||held["1"]){
      var d2=held[String(GS.lastPressed)]?GS.lastPressed:(held["-1"]?-1:1);
      var it=resolve(d2,held[String(-d2)]);
      var tx=GS.pl.p!.x+d2*P.stepX, ty=GS.pl.p!.y+(it.up?P.stepY:-P.stepY);
      if(it.plat){ tx=it.plat.x; ty=it.plat.y; }
      ctx.strokeStyle = it.plat ? (it.up?"rgba(90,209,168,.95)":"rgba(154,107,255,.95)")
                                : "rgba(255,107,107,.9)";
      ctx.lineWidth=2.5; ctx.setLineDash(it.plat?[]:[5,4]);
      rr(sx(tx)-P.platW/2-3,sy(ty)-3,P.platW+6,P.platH+6,6); ctx.stroke(); ctx.setLineDash([]);
    }
  }

  for(var e2=0;e2<GS.debris.length;e2++){
    var b=GS.debris[e2];
    ctx.save();
    ctx.globalAlpha=Math.max(0,Math.min(1,b.life/0.5));
    ctx.translate(sx(b.x),sy(b.y)); ctx.rotate(b.rot);
    ctx.fillStyle = b.col ? "rgba("+b.col+",.95)" : "rgba(201,166,122,.9)";
    rr(-b.w/2,0,b.w,b.col?b.w:P.platH,b.col?1.5:3); ctx.fill();
    ctx.restore();
  }
  ctx.globalAlpha=1;

  // enemies: a crimson cube with a slit visor. on its perch it flashes a warning first.
  var fs=Math.min(P.platW*0.5,26);
  for(var fi=0;fi<GS.foes.length;fi++){
    var fo=GS.foes[fi], FX=sx(fo.x), FY=sy(fo.y);
    if(fo.st==="tele"){
      var pulse=0.5+0.5*Math.sin(GS.gt*38);
      ctx.strokeStyle="rgba(255,80,80,"+(0.35+0.6*pulse)+")"; ctx.lineWidth=3;
      rr(FX-fs/2-5,FY-fs-5,fs+10,fs+10,8); ctx.stroke();
      ctx.fillStyle="rgba(255,90,90,.95)"; ctx.font="bold 15px system-ui,sans-serif";
      ctx.textAlign="center"; ctx.fillText("!",FX,FY-fs-10);
      ctx.globalAlpha=0.55+0.45*pulse;
    }
    ctx.fillStyle="rgba(0,0,0,.3)";
    ctx.beginPath(); ctx.ellipse(FX,FY+3,fs*0.5,3.5,0,0,6.3); ctx.fill();
    ctx.fillStyle="#d8344a"; rr(FX-fs/2,FY-fs,fs,fs,5); ctx.fill();
    ctx.fillStyle="rgba(20,4,8,.85)";                         // visor
    rr(FX-fs/2+4,FY-fs*0.68,fs-8,fs*0.2,2); ctx.fill();
    ctx.fillStyle="#ffd2d8";                                   // eyes, looking your way
    var look2 = GS.pl.x<fo.x ? -1 : 1;
    ctx.fillRect(FX-fs*0.22+look2*2,FY-fs*0.64,3,3);
    ctx.fillRect(FX+fs*0.12+look2*2,FY-fs*0.64,3,3);
    ctx.globalAlpha=1;
  }

  drawBeasts(sx,sy,fs);

  // the faller: cream cube, wide round eyes. a streak while it drops, a squash on landing.
  for(var ci=0;ci<GS.critters.length;ci++){
    var cr=GS.critters[ci], CX=sx(cr.x), CY=sy(cr.y), csq=Math.max(0,cr.sq);
    var cw=fs*(1+0.25*csq), ch=fs*(1-0.25*csq);
    if(cr.st==="fall" && cr.vy<-200){
      var grd=ctx.createLinearGradient(0,CY-fs-90,0,CY-fs);
      grd.addColorStop(0,"rgba(235,222,190,0)"); grd.addColorStop(1,"rgba(235,222,190,.35)");
      ctx.fillStyle=grd; ctx.fillRect(CX-fs*0.35,CY-fs-90,fs*0.7,90);
    }
    ctx.save(); ctx.translate(CX,CY-ch/2); ctx.rotate(cr.rot);
    if(cr.st!=="gone"){ ctx.fillStyle="rgba(0,0,0,.25)";
      ctx.beginPath(); ctx.ellipse(0,ch/2+3,cw*0.5,3,0,0,6.3); ctx.fill(); }
    ctx.fillStyle="#ebdcb6"; rr(-cw/2,-ch/2,cw,ch,6); ctx.fill();
    var lk = cr.st==="sit" ? (GS.pl.x<cr.x?-1.5:1.5) : 0;      // it watches you while it sits
    var blink = cr.st==="sit" && (GS.gt%1.7)<0.12;
    ctx.fillStyle="#3a3226";
    if(blink){ ctx.fillRect(-cw*0.28+lk,-ch*0.12,6,1.6); ctx.fillRect(cw*0.08+lk,-ch*0.12,6,1.6); }
    else{
      ctx.beginPath(); ctx.arc(-cw*0.2+lk,-ch*0.1,3.2,0,6.3); ctx.fill();
      ctx.beginPath(); ctx.arc(cw*0.2+lk,-ch*0.1,3.2,0,6.3); ctx.fill();
    }
    if(cr.st==="gone"){ ctx.fillRect(-3,ch*0.12,6,4); }      // a little 'o' of surprise
    ctx.restore();
  }

  for(var pz=0;pz<GS.puffs.length;pz++){
    var pf=GS.puffs[pz];
    ctx.strokeStyle="rgba("+(pf.col||"140,190,255")+","+Math.max(0,pf.life/0.32*0.55)+")";
    ctx.lineWidth=2.5;
    ctx.beginPath(); ctx.ellipse(sx(pf.x),sy(pf.y)-6,pf.r,pf.r*0.45,0,0,6.3); ctx.stroke();
  }
  drawBursts(sx,sy);

  // the air-jump lesson: which button glows, and a ghost doing the move from your tile
  drawTutorial(sx,sy);                           // the tutorial's goal ring
  var hint=tutHint()||djHint(), hb=hint?hint.btn:null;
  if(hb!==GS.hintBtn){ GS.hintBtn=hb; syncPad(); }
  if(hint && !hint.air){
    if(ghostFrom!==hint.from){ ghostFrom=hint.from; ghostT0=GS.gt; }
    var gs=Math.min(P.platW*0.5,26), gp=ghostAt(hint,GS.gt-ghostT0);
    if(gp.puff>=0 && gp.puff<0.32){                // the tap: same ring as a real air jump
      ctx.strokeStyle="rgba(255,209,102,"+(0.8*(1-gp.puff/0.32))+")"; ctx.lineWidth=2.5;
      ctx.beginPath(); ctx.ellipse(sx(gp.px!),sy(gp.py!)-6,P.stepX*2.6*gp.puff,P.stepX*1.17*gp.puff,0,0,6.3); ctx.stroke();
    }
    ctx.globalAlpha=0.7*Math.max(0,Math.min(1,gp.alpha));
    paintCube(ctx,"ghost",sx(gp.x),sy(gp.y),gs,gs,GS.gt,hint.dir);
    ctx.globalAlpha=1;
  }else ghostFrom=null;

  var s=Math.min(P.platW*0.5,26), sq=GS.pl.sq, sqk=sk.squish||0.28;
  if(sq<0){ sq = P.juice ? Math.max(-1,sq) : 0; sqk=0.3; }   // stretch on takeoff: the same for every skin
  var w=s*(1+sqk*sq), h=s*(1-sqk*sq);
  if(sk.squish && !GS.pl.ground && !riding() && !GS.rocket){      // squishy skins also stretch with speed in the air
    var st=Math.min(1,Math.abs(GS.pl.vy)/1100)*(sk.squish-0.28); w*=1-st; h*=1+st;
  }
  var shake = GS.reject>0 ? Math.sin(GS.reject*90)*5 : 0;
  var X=sx(GS.pl.x)+shake, Y=sy(GS.pl.y)+(GS.pl.ground ? dipY(GS.pl.p) : 0);   // rides the tile's dip
  if(Math.round(GS.pl.y/P.stepY)<=GS.shieldTo){   // shield: a soft bubble around the cube
    var milk=sk.id==="cow";                        // the Cow's shield is a milky glow
    if(milk){ ctx.fillStyle="rgba(255,255,250,"+(0.1+0.04*Math.sin(GS.now*5))+")"; ctx.beginPath(); ctx.arc(X,Y-s*0.5,s*1.05,0,6.3); ctx.fill(); }
    ctx.strokeStyle=(milk ? "rgba(255,255,245," : "rgba(130,190,255,")+(0.45+0.2*Math.sin(GS.now*5))+")"; ctx.lineWidth=2.5;
    ctx.beginPath(); ctx.arc(X,Y-s*0.5,s*1.05,0,6.3); ctx.stroke();
  }

  // skin trails: afterimages, stars or rainbow, laid down while airborne
  if(sk.trail){
    if(!GS.pl.ground && GS.state==="play" && GS.gt-(trailAt||0)>0.03){ GS.trail.push({x:GS.pl.x,y:GS.pl.y,t:GS.gt}); trailAt=GS.gt; }
    while(GS.trail.length && GS.gt-GS.trail[0].t>0.32) GS.trail.shift();
    for(var ti=0;ti<GS.trail.length;ti++){
      var tp=GS.trail[ti], age=(GS.gt-tp.t)/0.32, TX=sx(tp.x), TY=sy(tp.y);
      if(sk.trail==="ghost"){ ctx.globalAlpha=0.28*(1-age); paintCube(ctx,"ghost",TX,TY,w,h,GS.gt,0); }
      else if(sk.trail==="stars"){ ctx.globalAlpha=1-age; ctx.fillStyle="rgba(210,220,255,.95)";
        ctx.fillRect(TX-w*0.3+((ti*7)%5)*2,TY-h*0.6+((ti*11)%7)*2,2,2); }
      else{ ctx.globalAlpha=0.7*(1-age); ctx.fillStyle="hsl("+(45+270*(0.5-0.5*Math.cos(tp.t*0.9+ti*0.35)))+",85%,62%)";
        rr(TX-w*0.22,TY-h*0.62,w*0.44,h*0.44,3); ctx.fill(); }
    }
    ctx.globalAlpha=1;
  }

  if(GS.rocket && sk.id==="cow") drawUfo(X, Y-h-30+Math.sin(GS.now*6)*2, Y, true);   // abducted, not launched
  drawUnder(sx,sy,w,h);                          // record line, pixel dust, streak afterimages
  if(!cubeHidden()){
  ctx.fillStyle="rgba(0,0,0,.3)";
  ctx.beginPath(); ctx.ellipse(sx(GS.pl.x),Y+3,w*0.5,3.5,0,0,6.3); ctx.fill();
  if(GS.gt<GS.reviveGrace && GS.state==="play") ctx.globalAlpha = (GS.gt*12)%2<1 ? 0.35 : 1;   // grace blink
  var lookDir = GS.pl.vx>1 ? 1 : GS.pl.vx<-1 ? -1 : (GS.lastIntent ? GS.lastIntent.dir : 0);
  paintCube(ctx, sk.id, X, Y, w, h, GS.gt, lookDir);
  if(GS.state==="dead"){ ctx.fillStyle="rgba(255,90,90,.6)"; rr(X-w/2,Y-h,w,h,5); ctx.fill(); }
  if(GS.pl.boost){                                  // charged by a spring
    ctx.strokeStyle="rgba(164,222,96,.95)"; ctx.lineWidth=2.5;
    rr(X-w/2-3,Y-h-3,w+6,h+6,7); ctx.stroke();
  }
  ctx.globalAlpha=1;
  }

  drawDark(sx,sy,s);
  drawOver(sx,sy);                               // milestone numbers and death shards, even in the dark

  ctx.restore();                                 // back to screen space
  drawScreen();                                  // fall vignette, dark-zone flicker, relief flash
  if(hint) drawHint(hint);
  if(GS.flash>0){ ctx.fillStyle="rgba(255,107,107,"+(GS.flash*0.3)+")"; ctx.fillRect(0,0,GS.W,GS.H); GS.flash-=0.03; }

  $("hH")!.textContent=String(Math.max(0,Math.round(GS.pl.y/P.stepY)));
  $("hB")!.textContent=String(allBest());      // all-time best, live
  var row=Math.max(0,Math.round(GS.pl.y/P.stepY)), safeLeft=GS.shieldTo-row;
  var hp=$("hP")!, safe=safeLeft>=0 && GS.state==="play";
  if(safe!==hudSafe){ hudSafe=safe; $("hPl").textContent=t(safe ? "hud.safe" : "hud.danger"); }
  if(safe){ hp.textContent="🛡 "+safeLeft; hp.style.color="#82beff"; }
  else{
    var dz=danger(row);
    hp.textContent=Math.round(dz*100)+"%";
    hp.style.color = dz>0.66 ? "#ff6b6b" : dz>0.33 ? "#ffa24b" : "";   // warning orange: gold means reward
  }
}
// LIGHTS OUT: darkness everywhere except a soft glow around the cube. hazards and enemies
// keep a faint glow of their own, and the death line stays visible, so it's hard, not unfair.
function drawDark(sx: (x: number) => number, sy: (y: number) => number, s: number){
  var d=darkness(GS.pl.y/P.stepY);
  if(d<=0.001) return;
  var cx=sx(GS.pl.x), cy=sy(GS.pl.y)-s*0.5, R=P.darkR*(1+0.03*Math.sin(GS.now*3));
  var g=ctx.createRadialGradient(cx,cy,R*0.35,cx,cy,R);
  g.addColorStop(0,"rgba(4,6,10,0)");
  g.addColorStop(1,"rgba(4,6,10,"+(0.97*d)+")");
  ctx.fillStyle=g; ctx.fillRect(-GS.W*2,-GS.H*2,GS.W*5,GS.H*5);

  var a=d*(0.45+0.15*Math.sin(GS.now*4));
  for(var i=0;i<GS.plats.length;i++){                   // hazards glow faintly through the dark
    var q=GS.plats[i], X=sx(q.x), Y=sy(q.y);
    if(Y<-GS.H||Y>2*GS.H||X<-GS.W||X>2*GS.W) continue;
    var col = q.spk ? "240,96,96" : q.frag ? "214,150,110" : q.dn ? "150,118,240" : q.rat ? "96,200,210"
            : q.rkt ? "255,150,60" : q.shd ? "120,180,255" : null;
    if(!col) continue;
    ctx.strokeStyle="rgba("+col+","+a+")"; ctx.lineWidth=1.5;
    rr(X-P.platW/2,Y,P.platW,P.platH,4); ctx.stroke();
  }
  var eyes=function(x: number, y: number, c: string){
    ctx.fillStyle="rgba("+c+","+(d*0.8)+")";
    ctx.fillRect(sx(x)-s*0.22,sy(y)-s*0.64,3,3); ctx.fillRect(sx(x)+s*0.12,sy(y)-s*0.64,3,3);
  };
  for(i=0;i<GS.foes.length;i++) eyes(GS.foes[i].x,GS.foes[i].y,"255,120,130");
  for(i=0;i<BE.sleepers.length;i++) eyes(BE.sleepers[i].x,BE.sleepers[i].y,"160,230,170");
  for(i=0;i<BE.swoops.length;i++) if(BE.swoops[i].st==="warn"){       // its warning line too
    var wy=sy(BE.swoops[i].y)-s*0.75;
    ctx.strokeStyle="rgba(200,130,255,"+(0.6*d)+")"; ctx.lineWidth=3; ctx.setLineDash([10,8]);
    ctx.beginPath(); ctx.moveTo(-GS.W,wy); ctx.lineTo(2*GS.W,wy); ctx.stroke(); ctx.setLineDash([]);
  }
  for(i=0;i<BE.swoops.length;i++) if(BE.swoops[i].st==="fly") eyes(BE.swoops[i].x,BE.swoops[i].y+s*0.4,"255,221,102");
  if(P.showLine){                                       // the death line stays visible
    var dl=sy(deathY());
    ctx.strokeStyle="rgba(255,107,107,"+(0.45*d)+")"; ctx.setLineDash([8,7]); ctx.lineWidth=2;
    ctx.beginPath(); ctx.moveTo(-GS.W,dl); ctx.lineTo(2*GS.W,dl); ctx.stroke(); ctx.setLineDash([]);
  }
}

// the new enemies. swooper: a dark bat;
// sleeper: a green cube with closed eyes and a "z", wide-eyed when awake.
function drawBeasts(sx: (x: number) => number, sy: (y: number) => number, fs: number){
  for(var i=0;i<BE.swoops.length;i++){
    var w=BE.swoops[i], Y=sy(w.y)-fs*0.75;
    if(w.st==="warn"){                                  // the row it will cross
      var pl=0.5+0.5*Math.sin(GS.gt*30);
      ctx.strokeStyle="rgba(200,130,255,"+(0.5+0.5*pl)+")"; ctx.lineWidth=3; ctx.setLineDash([10,8]);
      ctx.beginPath(); ctx.moveTo(-GS.W,Y); ctx.lineTo(2*GS.W,Y); ctx.stroke(); ctx.setLineDash([]);
      var ex=w.dir>0 ? 14 : GS.W-14;                    // an arrow on the side it comes from
      if(P.juice){                                       // a fuse burning in from that side: when it reaches the middle, it comes
        var fu=1-Math.max(0,w.t/(P.swoopTele/1000));
        ctx.strokeStyle="rgba(225,175,255,.9)"; ctx.lineWidth=3;
        ctx.beginPath(); ctx.moveTo(ex,Y); ctx.lineTo(ex+w.dir*fu*Math.abs(GS.W*0.5-ex),Y); ctx.stroke();
      }
      ctx.fillStyle="rgba(210,150,255,"+(0.5+0.5*pl)+")";
      ctx.beginPath(); ctx.moveTo(ex+w.dir*10,Y); ctx.lineTo(ex-w.dir*4,Y-8); ctx.lineTo(ex-w.dir*4,Y+8); ctx.fill();
      continue;
    }
    var X=sx(w.x), flap=Math.sin(GS.gt*40)*fs*0.45;
    ctx.fillStyle="#3b2a55";
    ctx.beginPath(); ctx.moveTo(X-fs*0.25,Y); ctx.lineTo(X-fs*1.1,Y-flap); ctx.lineTo(X-fs*0.7,Y+fs*0.15); ctx.lineTo(X-fs*0.4,Y+fs*0.05); ctx.fill();
    ctx.beginPath(); ctx.moveTo(X+fs*0.25,Y); ctx.lineTo(X+fs*1.1,Y-flap); ctx.lineTo(X+fs*0.7,Y+fs*0.15); ctx.lineTo(X+fs*0.4,Y+fs*0.05); ctx.fill();
    ctx.fillStyle="#5a3f80"; ctx.beginPath(); ctx.arc(X,Y,fs*0.38,0,6.3); ctx.fill();
    ctx.fillStyle="#ffdd66"; ctx.fillRect(X-fs*0.18,Y-fs*0.12,3,3); ctx.fillRect(X+fs*0.08,Y-fs*0.12,3,3);
  }
  for(i=0;i<BE.sleepers.length;i++){
    var z=BE.sleepers[i], ZX=sx(z.x), ZY=sy(z.y), awake=z.st!=="sleep";
    var shake = z.st==="wake" ? Math.sin(GS.gt*70)*2.5 : 0;
    ctx.fillStyle="rgba(0,0,0,.3)"; ctx.beginPath(); ctx.ellipse(ZX,ZY+3,fs*0.5,3.5,0,0,6.3); ctx.fill();
    var breathe = awake ? 0 : Math.sin(GS.gt*2.2)*1.5;
    // winding up: it crouches lower the closer it is to lunging
    var cu = z.st==="wake" && P.juice ? 1-Math.max(0,z.t/(P.slpWind/1000)) : 0;
    var zw=fs*(1+0.18*cu), zh=fs*(1-0.28*cu);
    ctx.fillStyle = z.st==="wake" ? "#e0a030" : "#4fae6a";
    rr(ZX-zw/2+shake,ZY-zh-breathe,zw,zh+breathe,6); ctx.fill();
    ctx.fillStyle="#123a1e";
    // you're two steps away: one eye opens and follows you
    var peek = !awake && P.juice && Math.abs(GS.pl.x-z.x)<=P.stepX*2.2 && Math.abs(GS.pl.y-z.y)<=P.stepY*2.2;
    if(!awake){
      if(peek){
        var lk2 = GS.pl.x<z.x ? -1.2 : 1.2;
        ctx.beginPath(); ctx.arc(ZX-fs*0.2+lk2,ZY-fs*0.5,2.6,0,6.3); ctx.fill();
      }else ctx.fillRect(ZX-fs*0.28,ZY-fs*0.5,7,2);
      ctx.fillRect(ZX+fs*0.06,ZY-fs*0.5,7,2);
      var zt=(GS.gt*0.8+i*0.37)%1;                      // a drifting "z"
      ctx.fillStyle="rgba(200,240,210,"+(1-zt)+")"; ctx.font="bold "+(10+zt*6)+"px system-ui,sans-serif";
      ctx.textAlign="center"; ctx.fillText("z",ZX+fs*0.5+zt*8,ZY-fs-4-zt*18);
    }else{
      var ey=ZY-zh*0.55;
      ctx.beginPath(); ctx.arc(ZX-fs*0.2+shake,ey,3.4,0,6.3); ctx.fill();
      ctx.beginPath(); ctx.arc(ZX+fs*0.2+shake,ey,3.4,0,6.3); ctx.fill();
      if(z.st==="wake"){ ctx.fillStyle="rgba(255,190,80,.95)"; ctx.font="bold 15px system-ui,sans-serif";
        ctx.textAlign="center"; ctx.fillText("!",ZX,ZY-fs-8); }
    }
  }
}
// the Cow's UFO: a saucer with a dome and blinking lights; with beam, a tractor beam down to Y
function drawUfo(X: number, cy: number, beamTo: number, beam: boolean){
  if(beam){
    var g=ctx.createLinearGradient(0,cy,0,beamTo);
    g.addColorStop(0,"rgba(140,255,170,.45)"); g.addColorStop(1,"rgba(140,255,170,.06)");
    ctx.fillStyle=g; ctx.beginPath(); ctx.moveTo(X-8,cy+4); ctx.lineTo(X+8,cy+4); ctx.lineTo(X+26,beamTo+4); ctx.lineTo(X-26,beamTo+4); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle="rgba(170,235,255,.9)"; ctx.beginPath(); ctx.ellipse(X,cy-3,7,6,0,Math.PI,0); ctx.fill();   // dome
  ctx.fillStyle="#9aa6bd"; ctx.beginPath(); ctx.ellipse(X,cy,16,5,0,0,6.3); ctx.fill();                       // saucer
  ctx.fillStyle="#6c7891"; ctx.beginPath(); ctx.ellipse(X,cy+1.5,12,2.5,0,0,Math.PI); ctx.fill();
  for(var i=0;i<4;i++){                                                                                      // running lights
    var on=Math.floor(GS.now*8+i)%4===0;
    ctx.fillStyle=on ? "#b6ffcb" : "rgba(140,255,170,.45)";
    ctx.beginPath(); ctx.arc(X-10.5+i*7,cy+0.5,1.4,0,6.3); ctx.fill();
  }
}
// a pickup floating above its tile, bobbing, with a soft glow: rocket (orange) or shield (blue)
function drawPickup(q: Plat, X: number, Y: number){
  var bob=Math.sin(GS.now*3+q.gx)*3, cy=Y-20+bob, r=11;
  var cowUfo=q.rkt && curSkin().id==="cow";
  var col=cowUfo ? "140,255,170" : q.rkt ? "255,150,60" : "120,180,255";
  ctx.fillStyle="rgba("+col+","+(0.18+0.08*Math.sin(GS.now*5))+")";
  ctx.beginPath(); ctx.arc(X,cy,r+5,0,6.3); ctx.fill();
  ctx.fillStyle="rgba(0,0,0,.25)";                // shadow on the tile
  ctx.beginPath(); ctx.ellipse(X,Y+1,8-bob*0.5,2,0,0,6.3); ctx.fill();
  if(cowUfo){ drawUfo(X, cy, 0, false); return; }
  if(q.rkt){
    var h=r*1.7, w=r*0.55;
    if(Math.sin(GS.now*30)>-0.3){                 // flickering flame
      ctx.fillStyle="rgba(255,210,90,.9)";
      ctx.beginPath(); ctx.moveTo(X-w*0.5,cy+h*0.45); ctx.lineTo(X,cy+h*0.45+5+Math.random()*3); ctx.lineTo(X+w*0.5,cy+h*0.45); ctx.fill();
    }
    ctx.fillStyle="rgba(255,120,60,1)";
    ctx.beginPath(); ctx.moveTo(X,cy-h*0.55);       // nose, body, fins
    ctx.quadraticCurveTo(X+w,cy-h*0.25,X+w,cy+h*0.2); ctx.lineTo(X+w*1.7,cy+h*0.5); ctx.lineTo(X-w*1.7,cy+h*0.5);
    ctx.lineTo(X-w,cy+h*0.2); ctx.quadraticCurveTo(X-w,cy-h*0.25,X,cy-h*0.55); ctx.fill();
    ctx.fillStyle="rgba(255,240,220,.95)";
    ctx.beginPath(); ctx.arc(X,cy-h*0.08,w*0.45,0,6.3); ctx.fill();   // window
  }else{
    var sw=r*1.5, sh=r*1.8, top=cy-sh*0.5;
    ctx.fillStyle="rgba(120,180,255,1)";
    ctx.beginPath(); ctx.moveTo(X-sw*0.5,top); ctx.lineTo(X+sw*0.5,top);
    ctx.lineTo(X+sw*0.5,top+sh*0.45); ctx.quadraticCurveTo(X+sw*0.45,top+sh*0.8,X,top+sh);
    ctx.quadraticCurveTo(X-sw*0.45,top+sh*0.8,X-sw*0.5,top+sh*0.45); ctx.closePath(); ctx.fill();
    ctx.fillStyle="rgba(230,242,255,.9)";
    ctx.fillRect(X-1.2,top+sh*0.18,2.4,sh*0.55); ctx.fillRect(X-sw*0.28,top+sh*0.34,sw*0.56,2.4);
  }
}
var hudSafe=false;                                // the danger chip shows the shield's rows while it lasts
export function rr(x: number, y: number, w: number, h: number, r: number){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);
  ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();}
