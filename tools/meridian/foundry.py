"""OrbitScar. Run from the source directory with Blender 4.3 and -- towers or -- fleet."""
import sys,os
sys.path.insert(0,os.getcwd())
import forge as f
from forge import *
from mathutils import Quaternion
import json
names=['arc_projector','scatter_coil','snare_lattice']
aqua='40EBFD';plum='6D48BF';orange='FF591F';bone='F2E3C3';ruby='AE2938';edge='647995';stealth='172034';coal='091221';mint='38B5A0';ice='ECFFFF';lilac='CA84FF';sand='CE923F'
def scene(unit=False):
 global s
 studio(512,512,(0,-12,27 if unit else 10.45),(0,0,.88 if unit else 1.74),6.15 if unit else 7.85)
 s=f.s;s.cycles.samples=9;s.world.color=(.39,.44,.54)
 for c,light in [(aqua,(.01,.89,1)),(lilac,(.74,.17,1)),(ice,(.67,1,1))]:spark(c,light)
 for c in [bone,edge,coal,stealth,mint,ruby,sand,orange,plum]:
  m=ag.material(c);m.roughness=.37;m.metallic=.12 if c in [bone,orange,mint] else .38
 lamp((3,2,5),385,(.53,.72,1),2.5)
def hub(name,p):
 o=bpy.data.objects.new(name,None);s.collection.objects.link(o);o.location=p;o.empty_display_size=.31;return o
def attach(oset,o):
 for m in set(s.objects)-oset-{o}:
  if m.type=='MESH' and not m.parent:
   m.location-=o.location;m.parent=o
def beam(p,q,w,d,c,b=.024):
 a=Vector(p);v=Vector(q)-a
 o=box(*(a+v*.5),w,d,v.length,c,b);o.rotation_euler=v.to_track_quat('Z','Y').to_euler();return o
def pipe(p,q,r,c,n=16):
 a=Vector(p);v=Vector(q)-a
 o=cyl(*(a+v*.5),r,v.length,c,n,.012);o.rotation_euler=v.to_track_quat('Z','Y').to_euler();return o
def ball(x,y,z,r,c):
 bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2,radius=r,location=(x,y,z))
 o=bpy.context.object;o.data.materials.append(ag.material(c));return o
def deck(t,l,col,light):
 # Eight keyed pads and a rotating bearing on a fixed grid origin.
 sp(.11,2.03,.2,coal,12);shell(.31,2,1.86,.25,edge)
 sp(.48,1.85,.2,stealth);sp(.61,1.72,.09,light);shell(.73,1.72,1.48,.23,dk)
 for i in range(8):
  a=(i+.5)*T/8
  stud(a,1.83,.44,.63,.78,.53,coal,.075)
  stud(a,1.86,.65,.58,.66,.28,col if i%2 else edge,.06)
  stud(a,2.16,.59,.05,.36,.09,light,.014)
  stud(a,1.92,.812,.2,.28,.046,stealth,.006)
 if l:
  for j in [-1,1]:
   for k in [-1,1]:
    x=j*1.48;y=k*1.27
    box(x,y,.43,.8,.89,.71,stealth,.11)
    beam((x*1.14,y*1.13,.45),(x*.76,y*.85,1.14),.65,.65,bone if l==2 else col,.086)
    box(x,y-.37,.76,.52,.19,.16,sand)
    if l==2:
     box(x*1.15,y,.42,.61,.83,.54,coal,.07)
     box(x*1.15,y,.75,.52,.72,.16,col)
     for i in [-1,1]:box(x*1.15,y+.14*i,.84,.44,.09,.04,amber,.01)
 sp(.87,1.22,.24,tin,16);sp(1,1.15,.14,coal,16)
def lance(l):
 # Angular rail assembly, raised capacitors. Local forward is -Y.
 shell(1.51,1.04,.72,.96,navy,8);sp(1.81,.88,.37,coal);sp(1.98,.78,.13,aqua)
 for j in [-1,1]:
  beam((j*.79,0,1.15),(j*.77,-.1,2.54),.49,.86,bone,.092)
  box(j*.77,-.56,1.78,.23,.1,.69,navy)
  box(j*.77,-.62,1.94,.12,.055,.3,aqua)
  if l:
   q=j*(1.26+.24*l)
   beam((j*.93,.34,1.36),(q,.66,2.55+l*.4),.53,.71,navy,.058)
   beam((j*1.11,.03,1.71),(q,.31,2.43+l*.42),.34,.23,aqua)
   box(q,.62,2.52+l*.4,.63,.82,.31,bone,.065)
   cyl(q,.62,2.85+l*.4,.18,.42,aqua,8);cyl(q,.62,3.11+l*.4,.22,.17,deep,8)
   if l>1:
    # Open cooling vanes give the advanced silhouette width behind the weapon.
    beam((j*1.45,.74,2.12),(j*2.46,1.31,3.46),.55,.48,stealth)
    beam((j*2.46,1.31,3.46),(j*2.58,1.66,4.07),.46,.62,sand,.063)
    beam((j*2.21,1.02,3.15),(j*2.56,1.39,3.94),.21,.14,aqua)
    beam((j*1.58,.8,1.11),(j*2.08,1.21,2.84),.45,.6,bone,.065)
    box(j*2.03,1.22,2.87,.55,.67,.3,sand,.066)
 box(0,.47,2.46,1.47,1.36,1.11,navy,.24);box(0,.38,3.04,1.18,1.14,.26,bone,.1)
 for i in range(3):box(0,.7-.25*i,3.18,.79,.112,.047,deep,.01)
 for j in [-1,1]:
  pipe((j*.38,0,2.44),(j*1.17,0,2.44),.49,dk)
  pipe((j*1.17,0,2.44),(j*1.24,0,2.44),.32,aqua)
  pipe((j*1.24,0,2.44),(j*1.31,0,2.44),.18,navy)
 h=3.52+l*.39;y=-2.02-l*.26
 beam((0,.1,2.42),(0,y,h),.28,.29,aqua)
 for j in [-1,1]:
  x=j*(.36+.056*l)
  beam((x,.16,2.38),(x,y,h),.39,.51,bone,.06)
  beam((x,-.35,2.84),(x,y,h+.31),.22,.18,navy)
  beam((x,y+.5,h-.25),(x,y-.12,h+.06),.5,.61,stealth,.042)
  beam((x,y+.13,h-.03),(x,y-.04,h+.06),.54,.68,aqua)
  if l==2:beam((x*1.49,0,2.42),(x*1.7,y+.68,h-.32),.28,.39,sand)
def salvo(l):
 # Real bores with an angled launch plane.
 shell(1.42,1.11,.85,.82,deep);sp(1.78,.88,.2,orange)
 for j in [-1,1]:
  box(j*.94,.02,1.57,.8,1.24,1.03,coal,.18)
  box(j*.94,-.55,1.44,.71,.38,.74,orange,.12)
  for k in range(3):box(j*.94,-.73,1.39+k*.15,.51,.1,.069,coal,.01)
 count=[1,2,2][l];cols=[3,2,3][l];rows=[2,2,3][l]
 for j in range(count):
  x=(j-(count-1)*.5)*[0,2.04,2.48][l];h=2.24+l*.3
  wid=cols*.58+.37;hei=rows*.54+.38
  root=hub('Elevation', (x,0,h));old=set(s.objects)
  box(x,0,h,wid+.16,1.94,hei+.06,stealth,.14)
  box(x,-.04,h+.04,wid+.04,1.72,hei+.12,orange,.14)
  box(x,-.94,h,wid-.11,.23,hei-.13,coal,.085)
  for r in range(rows):
   for c in range(cols):
    X=x+(c-(cols-1)/2)*.58;Z=h+(r-(rows-1)/2)*.54
    for y,rad,col in [(-1.08,.269,edge),(-1.13,.211,blk),(-1.17,.121,amber if (c+r)%2==0 else red)]:
     pipe((X,y+.05,Z),(X,y-.04,Z),rad,col,8)
  for k in [-1,1]:
   box(x+k*wid*.37,0,h+hei*.5,.22,1.67,.19,bone,.05)
   box(x+k*wid*.5,.21,h,.19,.5,hei*.78,dk)
  for k in range(3):box(x,.44-.28*k,h+hei*.5+.086,wid*.46,.17,.05,deep,.01)
  attach(old,root);root.rotation_euler.x=-.41
 if l:
  box(0,.01,2.07,.57,2.02,.57,bone,.12);box(0,-1.06,2.08,.36,.14,.26,amber)
  if l==2:
   for k in [-1,1]:cyl(k*.18,.73,3.11,.063,2.1,edge);cyl(k*.18,.73,4.17,.09,.17,amber)
def veil(l):
 # Split antenna with an open central aperture.
 shell(1.44,1.12,.81,.86,plum,8);sp(1.9,.87,.14,coal);sp(2.03,.73,.15,lilac)
 sp(2.19,.63,.13,bone);sp(2.33,.43,.15,dk)
 h=3.04+.32*l
 ball(0,0,h,.45+.09*l,lilac);ball(0,-.35-.078*l,h+.1,.21,ice)
 for j in [-1,1]:
  x=j*(1.56+l*.155)
  beam((j*.66,0,1.42),(x,0,h-.45),.51,.73,deep,.09)
  beam((j*.66,-.36,1.52),(x,-.36,h-.45),.28,.17,plum)
  beam((x,0,h-.51),(x*.72,0,h+.71),.4,.84,bone,.065)
  beam((x*.87,-.13,h-.42),(x*.6,-.13,h+.71),.16,.48,lilac)
  box(x,0,h-.41,.62,.95,.38,plum,.09)
  if l:
   beam((j*1.03,.17,1.77),(j*2.16,.31,2.49),.48,.82,plum)
   beam((j*2.14,.33,2.38),(j*2.45,.33,3.17+l*.25),.31,.57,edge if l==1 else bone)
   box(j*2.42,.33,3.17+l*.25,.32,.59,.18,lilac)
 if l==2:
  for j in range(3):
   a=(j-1)*.98
   arc(0,0,1.48,1.47,1.8,.28,a-1.57,.88,plum)
   arc(0,0,1.61,1.45,1.69,.1,a-1.57,.84,lilac)
  for j in [-1,1]:
   beam((j*.52,1.05,1.54),(j*.38,1.42,4.13),.28,.57,plum)
   cyl(j*.38,1.41,4.28,.17,.45,ice)
def tower(t,l):
 scene();name=names[t]+str(l)
 deck(t,l,[navy,orange,plum][t],[aqua,amber,lilac][t])
 post=hub('Traverse bearing',(0,0,1));objs=set(s.objects)
 [lance,salvo,veil][t](l)
 for o in set(s.objects)-objs:
  if not o.parent and o.type in ['MESH','EMPTY']:o.location-=post.location; o.parent=post
 for j in (0,8):
  post.rotation_euler.z=-pi*.25+j*T/8;post.keyframe_insert(data_path='rotation_euler',frame=j*12+1)
 for fc in post.animation_data.action.fcurves:
  for k in fc.keyframe_points:k.interpolation='LINEAR'
 s.frame_start=1;s.frame_end=96;s.frame_set(1)
 save(name)
 s.render.resolution_x=s.render.resolution_y=224;s.cycles.samples=4
 for i in range(1,8):
  s.frame_set(i*12+1);ag.draw(s,D/'rotating'/(name+'d'+str(i)+'.png'))
if 'towers' in sys.argv:
 for t in range(3):
  for l in range(3):
   if os.getenv('ONLY',str(t)+str(l))==str(t)+str(l):tower(t,l)
def tracks(t,l,c):
 wide=[1.20,.93,1.1,1.52,1.22,1.09][t];half=[1.42,1.58,1.4,1.53,1.8,1.29][t]
 for j in [-1,1]:
  x=j*wide;w=[.75,.58,.5,.94,.66,.76][t]
  box(x,0,.51,w,half*2.25,.79,coal,.15)
  for k in range(12):
   y=(k-5.5)*half*.177
   box(x,y,.92,w+.05,half*.117,.115,edge,.02)
  for end in [-1,1]:
   box(x,end*half*.52,1,w*.85,half*.73,.31,stealth,.055)
   box(x,end*half*.56,1.21,w*.74,half*.61,.18,c,.05)
   box(x,end*half*.84,1.33,w*.65,.16,.09,amber if end==1 else ice,.019)
   if l:
    box(x+j*.24,end*half*.49,1.14,w*.83,half*.9,.49,c,.12)
    box(x+j*.24,end*half*.4,1.41,w*.85,.21,.09,bone if t!=0 else orange)
    box(x+j*.24,end*half*.64,1.4,w*.84,.12,.04,coal,.01)
  if l==2:
   extr('Reactive skirts',[(j*u,y) for u,y in [(-.3,-.48),(.28,-.89),(.69,-.32),(.66,.81),(.04,.69),(-.37,.25)]][::j],.44,stealth,(x+j*.28,.14,1.22),.062)
   box(x+j*.77,.34,1.48,.26,.87,.15,sand,.027)
   for k in range(3):box(x+j*.5,k*.2-.02,1.47,.28,.1,.08,edge,.02)
def airframe(l):
 # Ring thrusters, delta tail. Ducts keep an open center.
 extr('Keel',[(0,-2.02),(.64,-.76),(.57,.42),(.27,1.89),(-.27,1.89),(-.57,.42),(-.64,-.76)],.5,deep,(0,0,1.08),.1)
 for k in [-1,1]:
  for j in [-1,1]:
   x=k*(1.3+.185*l);y=j*1.11+.16
   beam((0,j*.49,1.08),(x,y,1.16),.42,.28,mint)
   for r,w,h,c in [(.69,.22,1.25,coal),(.62,.11,1.41,mint),(.49,.065,1.44,aqua)]:
    for a in [0,pi]:
     o=arc(x,y,h,r-w,r,.22,a,pi,c)
   for a in range(3):box(x,y,1.31,.91,.09,.08,edge,.014,T*a/6)
   cyl(x,y,1.39,.16,.22,bone,8)
  if l:
   beam((k*.34,-.16,1.27),(k*2.36,.36,1.52),.38,.32,bone)
   box(k*2.23,.32,1.68,.29,.68,.28,mint,.045)
  if l==2:
   beam((k*.32,.51,1.33),(k*.91,2.31,1.54),.29,.48,mint)
   box(k*.87,2.16,1.67,.54,.53,.33,sand,.045);box(k*.87,2.39,1.79,.41,.21,.23,aqua)
   box(k*.53,-1.25,1.42,.26,1.89,.34,bone,.05)
  box(k*.45,.79,1.71,.18,1.02,.23,stealth,.05,k*.22)
 extr('Fairing',[(0,-1.85),(.64,-.49),(.46,.93),(0,1.42),(-.46,.93),(-.64,-.49)],.54,mint,(0,0,1.47),.088)
 ball(0,-.62,1.78,.43,deep);box(0,-.87,2.08,.53,.2,.11,aqua)
def cabin(i,l,c):
 box(0,.02,.81,2.05,3.04,.67,coal,.14)
 extr('Glacis',[(-.69,-1.84),(.69,-1.84),(1.13,-.83),(.9,1.47),(-.9,1.47),(-1.13,-.83)],.48,c,(0,0,1.1),.12)
 box(0,1.23,1.39,1.36,.58,.19,stealth,.08)
 for n in range(5):box((n-2)*.23,1.24,1.5,.088,.38,.08,edge,.02)
 box(0,-1.35,1.35,1.36,.41,.18,stealth,.067);box(0,-1.41,1.45,.84,.16,.07,aqua)
 for k in [-1,1]:
  box(k*.77,-.99,1.34,.37,.77,.18,edge,.05,k*-.38)
  box(k*.7,-1.61,1.28,.23,.22,.21,hot)
  if l:pipe((k*.73,.81,1.27),(k*.76,1.95,1.59),.21,deep);cyl(k*.76,1.81,1.78,.15,.19,amber)
  if l==2:box(k*.64,-1.64,1.52,.36,.68,.18,bone,.03,k*.34)
def blade(l):
 for k in [-1,1]:
  beam((k*.88,-.6,1.17),(k*1.47,-1.72,1.22),.22,.27,tin)
  beam((k*.06,-2.17,1.12),(k*(1.94+.19*l),-1.56,1.12),.68,.94,edge,.08)
  beam((k*.06,-2.31,1.58),(k*(1.94+.19*l),-1.7,1.58),.28,.16,warm)
  for j in range(3+l):
   x=.36+j*.45;box(k*x,-2.21+x*.27,1.69,.22,.66,.19,coal,.045,k*.27)
  if l:
   box(k*1.83,-1.77,1.53,.45,.88,.42,bone,.062,k*.32)
  if l==2:
   box(k*1.36,-1.97,1.47,.41,1.56,.47,sand,.06,k*.22)
   beam((k*1.6,-1.62,1.43),(k*2.45,-2.56,1.76),.55,.33,bone)
   beam((k*1.31,.65,1.29),(k*1.81,2.08,1.94),.65,.59,navy,.08)
   box(k*1.78,1.98,2.19,.6,.32,.12,amber)
def shield(l):
 for n in range(3):cyl(0,0,1.49+.18*n,1.17-.16*n,.25,[deep,plum,lilac][n],8)
 sp(2.16,.66,.36,coal,8);sp(2.4,.52,.16,bone,8);ball(0,0,2.45,.34,lilac)
 for n in range(6):
  a=T*n/6+.52
  arc(0,0,2,1.1,1.31,.43,a,.82,plum)
  if l:
   stud(a,1.55,1.71,.86,.36,.32,tin)
   arc(0,0,1.95,1.62,1.92,.5,a,.67,bone)
   arc(0,0,2.22,1.65,1.82,.11,a,.57,lilac)
  if l==2:
   stud(a,2.01,1.82,.62,.46,.49,plum,.08)
   stud(a,2.21,2.11,.24,.46,.16,sand)
   arc(0,0,2.24,2.3,2.64,.23,a,.56,plum)
   arc(0,0,2.32,2.58,2.71,.18,a,.51,lilac)
def weapons(t,l,c):
 sp(1.48,.81,.25,coal);sp(1.67,.74,.18,edge)
 if t==1:
  for k in [-1,1]:
   x=k*(.43+l*.077);box(x,-.92,1.93,.31,2.99,.3,edge)
   box(x,-.64,1.99,.45,1.39,.49,stealth,.067)
   box(x,-2.3,2.02,.41,.6,.38,ruby,.035);box(x,-2.43,2.24,.32,.13,.12,amber)
   if l:box(x*1.29,-1.1,2.22,.2,1.71,.2,bone)
  box(0,.02,2.04,.73,1.88,.47,c,.11);box(0,-.18,2.31,.33,1.07,.13,deep)
 elif t==0:
  box(0,-1.32,1.94,.5,2.51,.42,tin,.06)
  box(0,-1.21,2.13,.68,1.01,.38,coal,.06)
  box(0,-2.28,2.06,.72,.64,.48,navy,.08);box(0,-2.39,2.33,.54,.17,.1,aqua)
  sp(1.91,.94,.43,navy,8);sp(2.21,.81,.26,c,8);sp(2.42,.45,.24,deep,8)
  cyl(.04,-.03,2.58,.29,.11,sand,8)
 elif t==3:
  box(0,0,1.93,1.82,1.65,.54,navy,.18)
  for k in [-1,1]:
   box(k*.5,-.65,2.18,.57,1.86,.58,coal,.11);box(k*.5,-1.32,2.47,.41,.3,.12,amber)
   box(k*.56,.22,2.32,.71,1.12,.45,edge,.12)
 if l:
  for k in [-1,1]:
   box(k*.84,.03,2.07,.56,1.19,.57,c,.097)
   box(k*.84,.07,2.38,.38,.66,.12,stealth,.04)
   for j in range(2):box(k*.84,j*.28-.1,2.47,.31,.09,.06,amber)
   if l==2:
    box(k*1.13,.31,2.03,.55,1.34,.54,stealth,.08)
    box(k*1.14,.35,2.34,.4,.78,.22,sand)
    pipe((k*1.08,.64,1.97),(k*1.31,1.53,2.4),.11,tin)
def fleet(t,l):
 scene(True);c=[bone,ruby,mint,navy,warm,plum][t]
 if t==5 and l==2:s.camera.data.ortho_scale=6.74
 name='unit'+str(t)+('m'+str(l+1) if l else '')
 if t==2:airframe(l)
 else:
  tracks(t,l,c);cabin(t,l,c)
  if t==3:blade(l)
  if t==4:
   for k in range(2+l):
    y=1.36-k*.67
    box(0,y,1.71,1.92,.64,.86,deep,.082)
    box(0,y,2.11,1.81,.54,.3,warm,.064)
    for j in [-1,1]:box(j*.54,y,2.29,.14,.67,.1,coal)
   if l==2:
    for j in [-1,1]:box(j*1.64,.43,1.72,.71,1.69,.65,warm,.11);box(j*1.64,.42,2.06,.73,.19,.1,coal)
  if t==5:shield(l)
 turret=t in [0,1,3]
 if turret:
  pivot=hub('Gun yaw',(0,0,1.45));old=set(s.objects);weapons(t,l,c);attach(old,pivot)
  for frame,a in [(1,0),(17,1.61),(39,-1.61),(56,0)]:
   pivot.rotation_euler.z=a;pivot.keyframe_insert(data_path='rotation_euler',frame=frame)
  s.frame_end=56;s.frame_set(1)
 save(name)
 if turret:
  s.render.resolution_x=s.render.resolution_y=256;s.cycles.samples=5
  for part in ['hull','gun']:
   for o in s.objects:
    if o.type=='MESH':o.hide_render=(o.parent==pivot)!=(part=='gun')
   ag.draw(s,D/'rotating'/(name+part+'.png'))
if 'fleet' in sys.argv:
 for t in range(6):
  for l in range(3):
   if os.getenv('ONLY',str(t))==str(t) and os.getenv('TIER',str(l))==str(l):fleet(t,l)
