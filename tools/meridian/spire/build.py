"""Blender export. Run from tools/meridian, one level at a time."""
from pathlib import Path
import sys,os
sys.path.insert(0,str(Path(__file__).resolve().parent))
from industry import *
def uv(o):
 p=world_to_camera_view(f.s,f.s.camera,o.matrix_world.translation)
 return [round(p.x,6),round(1-p.y,6)]
def build(t,l):
 scene();s=f.s;palette()
 s.cycles.samples=8;s.cycles.max_bounces=1
 name=names[t]+str(l);apex=l==4;pad(t,apex)
 root=hub('Traverse bearing',(0,0,1))
 root['tier']=l+1;root['family']=names[t]
 socket('Contact',(0,0,0));old=set(s.objects)
 if t==0:acceleration(apex)
 if t==1:missile_battery(apex)
 if t==2:skyscreen(apex)
 for o in set(s.objects)-old:
  if not o.parent and o.type in ['MESH','EMPTY']:o.location-=root.location;o.parent=root
 for j in [0,8]:
  root.rotation_euler.z=-pi*.25+j*T/8;root.keyframe_insert(data_path='rotation_euler',frame=j*12+1)
 for fc in root.animation_data.action.fcurves:
  for k in fc.keyframe_points:k.interpolation='LINEAR'
 s.frame_start=1;s.frame_end=96;s.frame_set(1)
 s['family']=names[t];s['level']=l+1;s['front']='-Y';s['units']='m'
 # Derive sockets and bounding margin from the actual camera, not hand-written offsets.
 meta={};margin=1
 for j in range(8):
  s.frame_set(j*12+1);id=name+('d'+str(j) if j else '')
  def points(prefix):return [uv(o) for o in sorted(s.objects,key=lambda x:x.name) if o.name.startswith('Port.'+prefix)]
  meta[id]=dict(muzzle=points('Outlet')[0],ground=points('Contact')[0],axis=uv(root),discharge=points('Bore'),source='master')
  mat=s.camera.matrix_world.inverted()
  for o in s.objects:
   if o.type!='MESH':continue
   rel=mat@o.matrix_world
   for p in o.bound_box:
    q=rel@Vector(p);margin=min(margin,.5-max(abs(q.x),abs(q.y))/s.camera.data.ortho_scale)
 print(name,'bounding box margin',margin,flush=True)
 s.frame_set(1)
 if margin<.003:raise ValueError('Potential clipping. Review geometry before export.')
 ag.snapshot(D/'masters'/(name+'.blend'))
 for j in range(8):
  path=D/('rotating' if j else 'assets')/(name+('d'+str(j) if j else '')+'.png')
  s.frame_set(j*12+1);s.render.resolution_x=s.render.resolution_y=224 if j else 512;s.cycles.samples=4 if j else 8
  temp=path.with_suffix('.inprogress.png')
  ag.draw(s,temp);temp.replace(path)
 (D/'spire'/(name+'.json')).write_text(json.dumps(meta,indent=1))
if __name__=='__main__':
 t,l=map(int,sys.argv[-2:]);assert t in range(3) and l in [3,4];build(t,l)
