"""AGES Blender modular industrial kit, metre units, +Z up, -Y front."""
import os,sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from foundry import *
from contextlib import contextmanager
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Matrix
from math import radians

# Distinct alloy response and an object-space, deterministic powder coat.
codes={
 'Graphite':'141F31','Gunmetal':'35495D','Unpainted':'8EA3B4','Ivory':'EBE2C4',
 'Anodized':'186484','Ceramic':'FFF5DE','Cobalt':'1F385B','Oxygen':'23DBE7',
 'Safety':'F4B446','Heat':'FA4E22','Oxide':'9B3927','Carbon':'080F19',
 'Brass':'C68539','Copper':'AC6540','Violet':'724BC0','Inverter':'342155',
 'Plasma':'DC84FF','Warning':'FE8523','Sterile':'A1F8FF','Nickel':'707C9C'
}
graph,steel,al,porcelain,az,white,blue,teal,yellow,verm, rust,carbon,brass,copper,violet,inverter,mag,alarm,live,nick=codes.values()
def palette():
 for alias,key in codes.items():
  m=ag.material(key);m.use_nodes=True;m['finish']=alias
  tree=m.node_tree;links=tree.links;node=tree.nodes.new
  bsdf=tree.nodes.get('Principled BSDF');rgb=m.diffuse_color
  if key in [teal,mag,alarm,live]:
   bsdf.inputs['Emission Color'].default_value=rgb
   bsdf.inputs['Emission Strength'].default_value=1.35 if key!=live else 2.2
   bsdf.inputs['Base Color'].default_value=tuple(x*.52 for x in rgb[:3])+(1,)
   continue
  alloy=key in [steel,al,nick,copper,brass]
  bsdf.inputs['Metallic'].default_value=.62 if alloy else .18
  bsdf.inputs['Roughness'].default_value=.36 if alloy else .54
  uv=node('ShaderNodeTexCoord');uv.location=(-950,180)
  n=node('ShaderNodeTexNoise');n.location=(-740,180);n.inputs['Scale'].default_value=5 if alloy else 8;n.inputs['Detail'].default_value=3
  links.new(uv.outputs['Object'],n.inputs['Vector'])
  n.name='Brushed oxide' if alloy else 'Powder coat'
  ramp=node('ShaderNodeValToRGB');ramp.location=(-490,180)
  a,b=ramp.color_ramp.elements;a.position=.25;b.position=.68
  a.color=tuple(.48*x+.004 for x in rgb[:3])+(1,);b.color=tuple(x*1.03 for x in rgb[:3])+(1,)
  links.new(n.outputs['Fac'],ramp.inputs[0]);links.new(ramp.outputs[0],bsdf.inputs['Base Color'])
  if alloy:
   bump=node('ShaderNodeBump');bump.location=(-260,-160);bump.inputs['Strength'].default_value=.16;bump.inputs['Distance'].default_value=.018
   links.new(n.outputs['Fac'],bump.inputs['Height']);links.new(bump.outputs['Normal'],bsdf.inputs['Normal'])
def socket(label,p):
 o=hub('Port.'+label,p);o['mount']=label;return o
def plate(x,y,z,w,d,h,c,cut=.19):
 # Corner clips preserve broad highlights when projected to 32 px.
 q=min(w,d)*cut;u=w/2;v=d/2
 pts=[(-u+q,-v),(u-q,-v),(u,-v+q),(u,v-q),(u-q,v),(-u+q,v),(-u,v-q),(-u,-v+q)]
 return extr('Ceramic plate',pts,h,c,(x,y,z),min(.048,h*.19))
def studcap(x,y,z,r=.082):
 cyl(x,y,z,r,.07,carbon,8);cyl(x,y,z+.04,r*.62,.05,al,6)
def foil(a,r,z,c=yellow):
 # twin bars are modeled all the way through the asset pipeline.
 for j in [-.088,.088]:stud(a+j,r,z,.26,.106,.064,c,.009)
def bus(p,q,light,r=.12):
 pipe(p,q,r*1.4,graph)
 v=Vector(q)-Vector(p)
 for t in [.08,.84]:
  pipe(Vector(p)+v*t,Vector(p)+v*(t+.09),r*1.7,brass)
 pipe(Vector(p)+v*.19,Vector(p)+v*.8,r*1.48,light)
def carriage(p,q,r):
 v=Vector(q)-Vector(p);A=Vector(p)
 pipe(p,q,r*.73,al)
 for a,b,c,w in [(0,.38,graph,1.3),(.46,.56,copper,1.2),(.8,.95,graph,1.32)]:pipe(A+v*a,A+v*b,w*r,c)
def pad(kind,apex):
 c=[az,verm,violet][kind];light=[teal,alarm,mag][kind]
 sp(.09,2.24,.18,carbon,16);shell(.30,2.17,2.02,.25,steel,16)
 sp(.48,1.92,.16,graph);sp(.61,1.86,.13,light,16);shell(.75,1.88,1.56,.24,steel,16)
 for j in range(8):
  a=T*j/8;x,y=cos(a),sin(a)
  stud(a,2.01,.34,.65,.82,.5,graph,.074)
  stud(a,2.03,.61,.57,.76,.21,c if j%2 else porcelain,.043)
  stud(a,2.366,.47,.13,.46,.14,light)
  if j%2:
   foil(a,2.03,.746,carbon)
   if apex:
    stud(a,2.31,.24,.59,.95,.33,carbon,.064)
    stud(a,2.37,.52,.43,.65,.18,brass)
    stud(a,2.37,.65,.18,.58,.13,steel)
    stud(a,2.62,.26,.07,.72,.11,light)
  else:
   studcap(x*2.04,y*2.04,.73,.113)
  arc(0,0,.89,1.15,1.51,.21,a,.69,carbon);arc(0,0,.995,1.21,1.48,.09,a,.59,c)
 sp(.99,1.13,.21,al);sp(1.14,1.12,.17,graph);sp(1.25,.92,.11,brass)
 for j in range(4):socket('Foot'+str(j),(2*cos(j*T/4),2*sin(j*T/4),0))
def axis_cap(j,z,c):
 for x,h,r,col in [(1.16,.53,.58,graph),(1.46,.13,.46,brass),(1.58,.15,.35,c),(1.7,.1,.22,carbon),(1.77,.08,.125,c)]:
  pipe((j*(x-h/2),0,z),(j*(x+h/2),0,z),r,col,12)
def radiator(x,y,z,w,d,n):
 plate(x,y,z,w,d,.2,graph)
 for j in range(n):box(x,y+((j+.5)/n-.5)*d,z+.11,w*.83,d*.52/n,.089,al,.012)
def acceleration(apex):
 # Magnetic accelerator. Negative space between the rails and paired power blades.
 shell(1.57,.98,.84,.48,blue,12);sp(1.85,1.04,.12,teal);sp(2,1.05,.18,steel)
 plate(0,.21,2.38,2.37,2.45,1,graph)
 plate(0,.56,2.88,1.97,1.55,.28,porcelain)
 radiator(0,.73,3.07,1.23,1.03,5)
 for j in [-1,1]:
  axis_cap(j,2.41,teal)
  q=2.09 if not apex else 2.57
  beam((j*.73,.64,1.45),(j*q,1.46,2.81),.76,1.04,blue,.13)
  beam((j*.94,.37,1.55),(j*q,1.01,2.83),.48,.31,porcelain,.074)
  carriage((j*.58,-.85,1.49),(j*1.32,-.83,2.52),.17)
  bus((j*1.51,1.09,1.77),(j*q,1.42,3.38),teal,.16)
  # Air-gapped twin vanes, hinged away from the breech in the apex build.
  beam((j*q,1.39,2.44),(j*(q-.28),1.16,3.98),.63,.85,porcelain,.103)
  beam((j*q,.94,2.62),(j*(q-.28),.73,3.89),.27,.16,az)
  beam((j*q,.84,2.74),(j*(q-.28),.63,3.69),.13,.11,teal)
  plate(j*(q-.3),1.16,4.01,.64,.87,.25,brass)
  if apex:
   beam((j*2.28,.87,2.69),(j*3.23,.02,3.63),.42,.64,brass)
   beam((j*3.23,.02,3.63),(j*3.02,-.74,3.94),.39,.57,az)
   beam((j*2.89,-.75,3.69),(j*2.72,-1.33,3.87),.18,.39,live)
   bus((j*.44,1.66,1.78),(j*1.48,1.97,3.93),teal,.16)
 h=3.65 if not apex else 3.83
 reach=2.57 if not apex else 2.79
 v=Vector((0,-reach,h))-Vector((0,0,2.39));v.normalize()
 for j in [-1,1]:
  tip=Vector((j*.55,-reach,h));foot=Vector((j*.55,.1,2.37))
  beam(foot,tip,.68,.56,porcelain,.1)
  beam(foot+Vector((j*.37,0,0)),tip+Vector((j*.37,.11,0)),.23,.62,az,.05)
  for start,end,c,w in [(-1.29,-.94,graph,.81),(-.88,-.71,teal,.87),(-.59,-.04,blue,.78),(-.04,.09,brass,.77),(.09,.13,live,.43)]:
   beam(tip+v*start,tip+v*end,w,w,c,.031)
  socket('Bore'+('A' if j<0 else 'B'),tip+v*.135)
  if apex:
   beam((j*1.09,-.21,2.95),(j*1.34,-2.18,3.99),.32,.46,brass)
   beam((j*1.34,-2.18,3.99),(j*1.31,-2.53,3.98),.33,.48,teal)
 beam((0,-.47,2.58),(0,-reach+.25,h-.16),.255,.33,teal)
 if apex:
  # Central charged induction crown above the breech, with slender supports.
  for j in [-1,1]:beam((j*.67,.47,2.73),(j*.72,0,4.36),.21,.34,blue)
  for a in [0,pi]:
   arc(0,0,4.49,.58,.98,.23,a,2.9,brass)
   arc(0,0,4.62,.53,.81,.10,a,2.91,teal)
  ball(0,0,4.35,.34,live)
 socket('Outlet',(0,-reach-.08,h+.04))

def cartridge(x,y,z,r,hot):
 pipe((x,y+.1,z),(x,y-.062,z),r,al,12)
 pipe((x,y-.065,z),(x,y-.111,z),r*.82,carbon,12)
 pipe((x,y-.108,z),(x,y-.126,z),r*.47,alarm if hot else rust,8)
def magazine(index,x,y,h,w,angle,rows,cols):
 # The entire pod is editable at the trunnion, including its bore sockets.
 root=hub('Pod tilt '+str(index),(x,y,h));old=set(f.s.objects)
 d=1.86;hei=.51*rows+.29
 plate(x,y,h,w+.04,d,hei,graph)
 plate(x,y,h+.11,w-.04,d-.19,hei,verm)
 plate(x,y-d/2,h,w-.09,.22,hei-.077,carbon)
 for j in range(cols):
  for k in range(rows):
   X=x+(j-(cols-1)/2)*.525;H=h+(k-(rows-1)/2)*.51
   cartridge(X,y-1.02,H,.237,(index+j+k)%3!=0)
 socket('Bore'+str(index),(x,y-1.16,h))
 for j in [-1,1]:
  box(x+j*(w/2-.09),y,h+hei/2,.17,d,.24,porcelain if index%2 else brass,.052)
  box(x+j*w/2,y+.23,h,.135,.51,hei*.83,steel,.019)
  box(x+j*w/2,y+.24,h+hei*.41,.15,.39,.12,alarm)
 radiator(x,y+.22,h+hei/2+.155,w*.65,.85,4)
 for o in set(f.s.objects)-old:
  o.location-=root.location;o.parent=root
 root.rotation_euler.x=angle
def missile_battery(apex):
 shell(1.47,1.2,.95,.41,steel);sp(1.69,1.09,.13,alarm)
 plate(0,.07,1.93,3.44,2.21,.56,graph)
 for k in [-1,1]:
  carriage((k*.85,-.81,1.28),(k*1.85,-.36,2.54),.203)
  box(k*1.86,.17,2.19,.75,1.04,1.03,steel,.097)
  bus((k*1.19,1,1.43),(k*1.65,1,2.75),alarm,.091)
  for j in range(3):box(k*1.69,-1.02,1.65+j*.18,.59,.21,.08,verm,.015)
 # Split bank pair with a third centerline vertical-launch box.
 for j,k in enumerate([-1,1]):
  magazine(j,k*1.85,-.39,2.63,1.95,-.49,3,3)
 if apex:
  # Staggered four-wing assembly with rotating targeting mast in the central gap.
  for j,k in enumerate([-1,1]):
   beam((k*1.32,.49,2.05),(k*.98,1.28,3.29),.57,.67,rust)
   magazine(j+2,k*.92,1.26,3.56,1.61,-.61,2,2)
  for k in [-1,1]:
   beam((k*2.16,.52,2.15),(k*2.77,.27,3.23),.25,.34,verm)
   box(k*2.75,.13,3.41,.49,.89,.37,brass,.066)
   box(k*2.75,-.34,3.41,.39,.12,.25,alarm)
  plate(0,-.72,2.73,1.1,1.42,1.1,steel)
  plate(0,-.76,3.32,.94,1.22,.26,brass)
  box(0,-1.49,2.92,.69,.19,.24,teal)
  cyl(0,-.18,3.76,.115,1.25,graph);cyl(0,-.18,4.43,.15,.21,alarm)
  socket('Outlet',(0,-1.54,2.92))
 else:
  magazine(2,0,.29,3.25,1.5,-.65,3,2)
  plate(0,-1,2.07,1.51,.54,.59,verm)
  box(0,-1.29,2.11,.82,.07,.11,live)
  socket('Outlet',(0,-.68,3.95))
def iris(x,y,z,r,apex):
 # Open emitter halo spans distinct petals to stay legible at fitting scale.
 for i in range(6):
  a=i*T/6
  arc(x,y,z,r-.31,r,.235,a,.92,graph)
  arc(x,y,z+.155,r-.31,r-.11,.149,a,.93,mag)
  arc(x,y,z+.11,r-.12,r+.06,.21,a,.56,brass if apex else porcelain)
def skyscreen(apex):
 shell(1.61,1.11,.88,.67,inverter);sp(1.99,1.04,.14,mag,12)
 sp(2.16,1.06,.19,al);shell(2.42,.68,.99,.41,violet,8)
 sp(2.71,.81,.19,mag);sp(2.89,.59,.16,graph)
 h=3.78 if apex else 3.63
 for k in [-1,1]:
  beam((k*.64,-.21,1.47),(k*2.21,-.23,2.54),.67,.84,inverter,.09)
  beam((k*.97,-.58,1.78),(k*2.07,-.65,2.52),.32,.26,mag)
  beam((k*2.12,-.23,2.37),(k*1.94,0,3.28),.48,.65,porcelain,.09)
  plate(k*2.16,-.18,2.59,.76,.75,.48,violet)
  carriage((k*1.11,.67,1.53),(k*2.13,.83,2.65),.137)
  bus((k*.68,1.07,1.64),(k*1.89,.69,3.31),mag,.11)
 iris(0,0,3.17,2.11,False)
 ball(0,0,h,.688,mag);ball(0,-.51,h+.16,.315,live)
 if apex:
  iris(0,0,4.37,1.52,True)
  for j in range(3):
   a=T*j/3+pi/2
   u,v=cos(a),sin(a)
   beam((u*2,v*2,3.09),(u*1.43,v*1.43,4.31),.34,.43,brass)
  for j in range(6):
   a=T*j/6
   u,v=cos(a),sin(a)
   beam((u*1.1,v*1.1,1.42),(u*2.81,v*2.81,2.26),.47,.46,graph)
   arc(0,0,2.31,2.36,2.99,.41,a,.53,violet)
   arc(0,0,2.6,2.58,2.9,.25,a,.45,porcelain)
   arc(0,0,2.69,2.8,2.94,.19,a,.37,mag)
 else:
  for k in [-1,1]:
   beam((k*1.68,.04,2.7),(k*2.72,.18,3.53),.45,.66,violet)
   beam((k*2.62,.08,3.33),(k*2.41,.04,4.17),.41,.51,porcelain)
   box(k*2.41,0,4.22,.33,.47,.17,mag)
 socket('Outlet',(0,0,h));socket('Bore0',(0,0,h+.67))
