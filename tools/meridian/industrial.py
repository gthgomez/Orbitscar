"""AGES vehicle and settlement kit. From project root use bash generate.sh rigger."""
import os,sys
sys.path.insert(0,os.getcwd())
from foundry import *
import foundry
from math import radians
from random import Random
RUST='BE6A3A'
BRASS='DE9932'
white='F8ECCA'
steel='375063'
belt='202631'
def wear(hexes):
 # chipped ceramic with oxide staining through cavities and tool wear
 for code in hexes:
  m=ag.material(code);m.use_nodes=True;nodes=m.node_tree.nodes;links=m.node_tree.links;p=nodes.get('Principled BSDF')
  n=nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=21;n.inputs['Detail'].default_value=2.1
  ramp=nodes.new('ShaderNodeValToRGB');a,b=ramp.color_ramp.elements
  base=m.diffuse_color[:3];a.position=.34;b.position=.46
  a.color=(*[v*.35 for v in base],1);b.color=(*base,1)
  links.new(n.outputs['Fac'],ramp.inputs[0]);links.new(ramp.outputs[0],p.inputs[0])
  p.inputs['Roughness'].default_value=.5
  p.inputs['Metallic'].default_value=.24
def slab(pts,h,z,c,b=.035):
 return extr('Shield',pts,h,c,(0,0,z),b)
def leg(x,l):
 k=1 if x>0 else -1
 # independently keyed drive pods, cast wheel train and separate track shoes
 parent=hub(('Port' if k<0 else 'Starboard')+' bogie',(x,0,.52));old=set(foundry.s.objects)
 box(x,0,.53,.85,3.68,.91,blk,.24)
 for n in range(5):
  y=-1.26+n*.63
  pipe((x,y,.48),(x+k*.45,y,.48),.35,belt)
  pipe((x+k*.42,y,.48),(x+k*.47,y,.48),.21,steel)
  pipe((x+k*.46,y,.48),(x+k*.5,y,.48),.076,BRASS)
 for n in range(13):
  y=-1.64+n*.27
  box(x,y,1.02,1,.19,.12,steel,.014)
  box(x+k*.31,y-.015,1.091,.21,.12,.046,tin,.01)
 for sign in [-1,1]:
  y=sign*.87
  box(x-.12*k,y,1.24,.77,1.1,.38,steel,.09)
  box(x-.12*k,y,1.44,.71,.98,.21,white,.063)
  box(x-.13*k,y+.26,1.57,.65,.19,.064,orange,.012)
  for m in [-1,1]:
   cyl(x-.11*k+m*.21,y-.24,1.57,.067,.082,deep,8,.008)
  box(x-.15*k,sign*1.41,1.31,.49,.21,.19,amber if sign==1 else aqua,.04)
 if l:
  beam((x+k*.4,.78,1.19),(x+k*.79,.22,1.4),.32,.32,steel)
  beam((x+k*.4,-.78,1.19),(x+k*.79,-.22,1.4),.32,.32,steel)
  box(x+k*.69,0,1.49,.37,1.45,.44,BRASS,.071)
  for j in range(3):box(x+k*.7,-.41+j*.43,1.71,.32,.19,.08,coal,.02,k*.28)
 if l==2:
  for sign in [-1,1]:
   x1=x+k*.77
   beam((x1,sign*.61,1.45),(x1+k*.31,sign*1.17,1.79),.45,.42,bone)
   box(x1+k*.33,sign*1.21,1.94,.39,.34,.25,stealth,.03)
   box(x1+k*.34,sign*1.21,2.09,.29,.18,.06,aqua if sign<0 else amber,.01)
 attach(old,parent)
 for frame,d in [(1,0),(7,.065*k),(14,0),(21,-.06*k),(28,0)]:
  parent.location.z=.52+d;parent.keyframe_insert(data_path='location',frame=frame)
def crawler(l):
 scene(True);s=foundry.s;s.cycles.samples=6
 s.camera.data.ortho_scale=6.42
 s.camera.location=(0,-7.1,26.6)
 s.camera.rotation_euler=(Vector((0,0,1.22))-s.camera.location).to_track_quat('-Z','Y').to_euler()
 wear([white,steel,BRASS])
 # sloped glacis, deep V plow, cooling vents
 box(0,0,.85,2.63,2.73,.74,belt,.27)
 slab([(-.79,-1.79),(.79,-1.79),(1.28,-.9),(1.03,1.39),(.64,1.67),(-.64,1.67),(-1.03,1.39),(-1.28,-.9)],.56,1.16,steel,.12)
 for k in [-1,1]:
  leg(k*1.4,l)
  beam((.29*k,-1.96,.95),(1.25*k,-1.35,1.24),.58,.47,white,.05)
  beam((.27*k,-2.04,1.24),(1.06*k,-1.57,1.47),.13,.14,BRASS)
  box(.78*k,-1.46,1.54,.37,.41,.27,coal,.058)
  box(.78*k,-1.62,1.64,.29,.18,.16,aqua)
  box(.87*k,1.36,1.47,.43,.82,.29,coal,.05,k*.26)
  cyl(.94*k,1.52,1.77,.25,.32,tin,10)
  cyl(.94*k,1.52,1.95,.18,.1,blk,10)
  cyl(.94*k,1.52,2.02,.09,.08,amber,10)
  if l:
   pipe((.67*k,1.47,1.33),(1.02*k,2.16,1.63),.2,deep)
   pipe((.95*k,2.05,1.58),(1.05*k,2.24,1.67),.17,orange)
 for j in range(4):box(0,1.11+j*.18,1.52,1.16,.113,.15,edge)
 sp(1.54,1.15,.17,coal,16);sp(1.65,1,.09,BRASS,16)
 pivot=hub('Gun yaw',(0,0,1.69));old=set(s.objects)
 # recessed crown, mantlet, illuminated bore and twin service jaws
 sp(1.78,.93,.27,deep,16)
 slab([(-.57,-.87),(.57,-.87),(.92,-.4),(.87,.61),(.47,1),(-.47,1),(-.87,.61),(-.92,-.4)],.57,2.12,white,.093)
 sp(2.45,.68,.14,steel,12)
 sp(2.57,.51,.14,coal,10)
 sp(2.71,.387,.17,BRASS,10)
 for k in [-1,1]:
  box(k*.69,.06,2.47,.31,.9,.24,orange if l==2 else tint(l),.05)
  box(k*.69,-.18,2.61,.25,.2,.08,ice if k<0 else aqua)
  if l>0:
   pipe((k*.95,-.82,2.12),(k*.95,.92,2.12),.224,steel)
   box(k*.95,.31,2.4,.29,.75,.24,white,.04)
   box(k*.95,-.86,2.16,.32,.35,.21,aqua,.04)
  if l==2:
   beam((k*.49,.69,2.27),(k*.73,1.37,2.26),.29,.26,BRASS)
   box(k*.73,1.38,2.48,.42,.38,.21,coal,.03)
   box(k*.73,1.38,2.62,.25,.31,.08,aqua)
 for j in range(3):box(0,-.12+j*.134,2.81,.43,.067,.06,tin,.009)
 ram=hub('Cannon recoil',(0,-.74,2.02));old2=set(s.objects)
 box(0,-1.05,2.01,.86,.82,.65,stealth,.12);box(0,-1.13,2.36,.65,.49,.16,BRASS)
 pipe((0,-1.34,2.15),(0,-2.65,2.15),.212,edge)
 for k in [-1,1]:
  box(k*.27,-2.02,2.18,.21,1.33,.32,white,.057)
  if l==2:box(k*.38,-1.81,2.39,.14,.73,.14,BRASS)
 box(0,-2.49,2.21,.84,.53,.51,deep,.078)
 box(0,-2.49,2.5,.69,.19,.1,aqua,.02)
 attach(old2,ram)
 for frame,d in [(1,0),(4,.23),(11,0),(28,0)]:
  ram.location.y=-.74+d;ram.keyframe_insert(data_path='location',index=1,frame=frame)
 attach(old,pivot)
 ram.parent=pivot;ram.location.z-=pivot.location.z
 for frame,a in [(1,0),(8,.88),(21,-.88),(28,0)]:
  pivot.rotation_euler.z=a;pivot.keyframe_insert(data_path='rotation_euler',frame=frame)
 s.frame_end=28;s.frame_set(1)
 name='unit0'+('m'+str(l+1) if l else '')
 save(name)
 s.render.resolution_x=s.render.resolution_y=256;s.cycles.samples=4
 for part in ['hull','gun']:
  for o in s.objects:
   if o.type=='MESH':o.hide_render=(o.parent in [pivot,ram])!=(part=='gun')
  ag.draw(s,D/'rotating'/(name+part+'.png'))
def tint(l):
 return [navy,BRASS][l]
if __name__=='__main__' and 'rig' in sys.argv:crawler(int(sys.argv[-1]))
