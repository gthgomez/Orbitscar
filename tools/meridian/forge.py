import bpy,math,sys,os,random
from pathlib import Path
from math import sin,cos,pi
from mathutils import Vector
D=Path(__file__).resolve().parent
sys.path.insert(0,str(D))
from ages_blender import world as ag
T=2*pi
iv='DDD4BA'; warm='F4AC38'; red='C44926'; dk='13202D'; tin='587083'; pale='AEC1C5'; deep='29394A'; blk='08121B'; glow='14BEDF'; hot='CCFFFF'; amber='FF872B'
def studio(w,h,eye,at,k):
 global s
 s=ag.studio(w,h,eye,at,k)
 s.cycles.samples=9;s.cycles.max_bounces=2
 s.world.color=(.32,.4,.51)
 for c in [iv,warm,red,dk,tin,pale,deep,blk,glow,hot,amber]:
  m=ag.material(c);m.metallic=.48 if c in (dk,tin,pale,deep) else .14;m.roughness=.36
  if c in (glow,hot,amber):
   m.use_nodes=True;n=m.node_tree.nodes.get('Principled BSDF');n.inputs['Emission Color'].default_value=m.diffuse_color;n.inputs['Emission Strength'].default_value=1.65 if c!=glow else .95
def lamp(p,power,c,r):
 d=bpy.data.lights.new('Light','POINT');d.color=c;d.energy=power;d.shadow_soft_size=r;o=bpy.data.objects.new('Light',d);o.location=p;s.collection.objects.link(o)
def geo(n,v,f,c,b=0,rot=0,p=(0,0,0)):
 o=ag.mesh(n,v,f,[c]);o.location=p;o.rotation_euler[2]=rot
 if b:
  m=o.modifiers.new('Machined edge','BEVEL');m.width=b;m.segments=3;m.harden_normals=True
  o.modifiers.new('Normal','WEIGHTED_NORMAL')
 return o
def extr(n,xy,h,c,p,b=0,a=0):
 k=len(xy);return geo(n,[(x,y,z*h/2) for z in (-1,1) for x,y in xy],[tuple(reversed(range(k))),tuple(range(k,2*k))]+[(i,(i+1)%k,(i+1)%k+k,i+k) for i in range(k)],c,b,a,p)
def box(x,y,z,w,d,h,c,b=.025,a=0):
 return extr('Panel',[(-w/2,-d/2),(w/2,-d/2),(w/2,d/2),(-w/2,d/2)],h,c,(x,y,z),b,a)
def cyl(x,y,z,r,h,c,k=48,b=.012):
 return extr('Hub',[(r*cos(T*i/k),r*sin(T*i/k)) for i in range(k)],h,c,(x,y,z),b)
def arc(x,y,z,r,R,h,a,span,c,b=.01):
 k=max(4,int(80*span/T));return extr('Collar',[(rad*cos(span*(i/k-.5)),rad*sin(span*(i/k-.5))) for rad,ids in [(R,range(k+1)),(r,reversed(range(k+1)))] for i in ids],h,c,(x,y,z),b,a)
def save(name):
 ag.snapshot(D/'masters'/(name+'.blend'));ag.draw(s,D/'assets'/(name+'.png'))
jade='228C79';navy='25456A';purple='8355D7';silver='8AA1AC';gold='C88A43'
def spark(c,color):
 m=ag.material(c);m.use_nodes=True;p=m.node_tree.nodes.get('Principled BSDF')
 p.inputs['Emission Color'].default_value=(*color,1);p.inputs['Emission Strength'].default_value=1.2
def stud(a,r,z,w,d,h,c,b=.02):
 return box(r*cos(a),r*sin(a),z,w,d,h,c,b,a)
def sp(z,r,h,c,n=12):return cyl(0,0,z,r,h,c,n,.018)
def shell(z,r,R,h,c,k=12):
 vs=[(rad*cos(T*i/k),rad*sin(T*i/k),zz) for rad,zz in [(r,z-h/2),(R,z+h/2)] for i in range(k)]
 return geo('Taper',vs,[tuple(reversed(range(k))),tuple(range(k,2*k))]+[(i,(i+1)%k,(i+1)%k+k,i+k) for i in range(k)],c,.026)
def ring(z,r,c,n=12):
 for i in range(n):arc(0,0,z,r-.07,r,.08,i*T/n,5.6/n,c,.008)
def foundation(col):
 sp(.12,2.24,.24,dk,8);sp(.27,2.16,.12,tin,8);shell(.52,1.95,1.68,.45,deep)
 for i in range(8):
  a=T*i/8
  stud(a,1.9,.39,.69,.59,.52,dk,.065);stud(a,1.93,.665,.61,.47,.11,col,.032)
  stud(a,2.25,.51,.04,.36,.081,amber,.008)
  for j in [-1,0,1]:stud(a+.064*j,1.91,.732,.31,.06,.035,blk,.006)
def make(name,l):
 studio(448,448,(10,-10,13),(0,0,1.65),6.85)
 s.cycles.samples=7;s.world.color=(.24,.29,.38)
 spark('5CFC91',(.035,.97,.18));spark('B56AFF',(.54,.035,1))
 col=[iv,red,warm,navy,jade,purple][name];foundation(col)
 if name==0:
  for z,r,R,h,c in [(.79,1.89,1.79,.29,iv),(1.14,1.73,1.63,.42,navy),(1.48,1.72,1.46,.33,iv),(1.72,1.4,1.4,.19,blk),(1.98,1.56,1.24,.36,gold),(2.53,1.12,.93,.92,deep),(3.15,1.1,.75,.38,iv),(3.46,.61,.61,.28,glow),(3.78,.71,.42,.35,navy),(4.08,.28,.08,.36,amber)]:shell(z,r,R,h,c)
  for z,r in [(1.15,1.7),(1.75,1.43),(2.75,1.06)]:ring(z,r,glow,18)
  for i in range(4):
   a=T*i/4;stud(a,1.42,1.31,.75,.89,1.75,deep,.12)
   stud(a,1.62,1.55,.52,.78,1.58,iv,.1);stud(a,1.89,1.48,.08,.32,1.1,navy);stud(a,1.94,1.52,.04,.14,.75,glow)
   stud(a,1.48,2.41,.62,.66,.27,gold)
   x,y=1.48*cos(a),1.48*sin(a)
   cyl(x,y,2.83,.088,.87,dk);cyl(x,y,3.32,.10,.15,glow)
 elif name==1:
  sp(1.02,1.37,.78,deep);sp(1.44,1.34,.14,red)
  for i in range(3):
   a=T*i/3;x,y=cos(a)*1.04,sin(a)*1.04
   for z,r,h,c in [(1.14,.69,1.09,tin),(1.76,.67,.29,dk),(2.32,.49,1.13,'5CFC91'),(2.98,.64,.23,deep),(3.12,.54,.15,iv),(3.24,.39,.15,red)]:
    cyl(x,y,z,r,h,c,12)
   for j in range(6):cyl(x+.53*cos(T*j/6),y+.53*sin(T*j/6),2.33,.061,1.23,dk,8)
 elif name==2:
  box(0,0,1.03,3.47,2.67,1.05,deep,.17)
  for i in [-1,1]:
   x=i*1.26;box(x,.13,1.74,.86,2.95,1.56,iv,.11);box(x,.3,2.58,.73,2.27,.16,warm,.052)
   for j in range(6):box(x,.1+j*.18,2.69,.55,.093,.05,dk,.01)
   box(x,-1.37,1.86,.52,.084,.24,glow)
  box(0,.51,2.09,1.69,1.91,1.45,navy,.16);box(0,.53,2.88,1.25,1.58,.23,tin,.076)
  for j in range(6):box(0,-.49,1.45+j*.18,1.63,.054,.08,glow if j==4 else dk)
  for j in range(3):box(0,-1.43-j*.26,1.13-j*.19,1.42,.42,.2,warm if j==0 else tin)
 else:
  shell(1.14,1.4,.89,.97,deep);sp(1.65,1.13,.19,iv);sp(1.89,.86,.35,dk);ring(1.91,.91,amber)
  for i in range(6):stud(T*i/6,1.34,1.05,.42,.51,.8,col,.05)
  if name==3:
   shell(2.61,.76,.43,1.22,tin);sp(3.21,.66,.2,navy);sp(3.55,.38,.68,glow)
   for i in range(3):
    a=T*i/3;stud(a,.78,3.23,.42,.39,1.84,iv,.084);stud(a,.79,4.18,.39,.36,.33,navy,.06);stud(a,.8,4.42,.23,.22,.24,glow)
   lamp((0,0,4),55,(0,.6,1),.56)
  if name==4:
   box(0,0,2.35,2.23,1.88,1.07,jade,.19);box(0,0,2.96,1.65,1.37,.23,iv,.09)
   for k in [-1,1]:
    for j in range(2):
     for y,r,d,c in [(-1.39,.23,1.79,dk),(-2.04,.27,.5,tin),(-2.32,.19,.065,amber)]:
      o=cyl(.64*k,y,2.1+.58*j,r,d,c,12);o.rotation_euler.x=pi/2
  if name==5:
   sp(2.51,.56,1.12,tin);shell(3.15,.53,1.53,.71,purple);sp(3.56,1.51,.14,deep)
   for i in range(4):ring(3.67,.41+i*.32,'B56AFF',8)
   sp(3.94,.093,.72,iv);sp(4.34,.23,.21,'B56AFF')
 if l:
  for j in range(4):
   a=T*j/4+T/8; x,y=1.92*cos(a),1.92*sin(a)
   for z,r,h,c in [(1.13,.31,1.42,navy),(1.73,.32,.36,gold),(2.09,.19,.44,glow),(2.46,.17,.37,deep),(2.87,.04,.58,iv)]:cyl(x,y,z,r,h,c,8)
  ring(.8,1.86,amber)
 f=['command_relay','matter_extractor','drop_cradle','arc_projector','scatter_coil','snare_lattice'][name]+str(l)
 ag.snapshot(D/'masters'/(f+'.blend'));ag.draw(s,D/'assets'/(f+'.png'))
if 'buildings' in sys.argv:
 for l in range(2):
  for n in range(3):make(n,l)
