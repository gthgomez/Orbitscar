"""Use linked instances to produce actual library salvage for OrbitScar."""
from pathlib import Path
import bpy,sys,json
from mathutils import Vector
here=Path(__file__).resolve().parent
sys.path.insert(0,str(here.parent))
from ages_blender import world as ag
s=ag.studio(224,224,(0,-12,8.89),(0,0,.18),3.98)
s.cycles.samples=6
s.world.color=(.4,.47,.51)
s.cycles.use_light_tree=False
arrangements=[
 [(3,-.43,.12,.04,-.37,1.09),(13,.61,-.11,.08,.32,.91),(2,-.25,.18,.27,1.46,.61)],
 [(10,0,.09,0,-.46,1.32),(11,-.36,-.18,.09,1.26,.88),(1,.43,.32,.34,-.54,.74)],
 [(15,.33,.21,.08,-.77,1.18),(7,-.5,.05,.24,2.71,.89),(5,-.32,-.22,.36,1.38,.72)],
 [(9,.04,-.08,0,-1.98,1.39),(4,-.29,.37,.3,.68,1.12),(14,.34,-.28,.42,.43,.79),(6,.09,-.07,.58,-.62,.88)]
]
with bpy.data.libraries.load(str(here/'Industrial.blend'),link=False) as (src,dest):
    dest.collections=[c for c in src.collections if c.startswith('Salvage ')]
for idx,assembly in enumerate(arrangements):
    for old in list(s.objects):
        if old.type=='EMPTY':bpy.data.objects.remove(old,do_unlink=True)
    for number,x,y,z,angle,scale in assembly:
        key='Salvage '+str(number).zfill(2)
        instance=bpy.data.objects.new(key,None)
        s.collection.objects.link(instance)
        instance.instance_type='COLLECTION'
        instance.instance_collection=bpy.data.collections[key]
        instance.location=(x,y,z)
        instance.rotation_euler.z=angle
        instance.scale=(scale,scale,scale)
    ag.draw(s,here.parent/'assets'/f'wreck{idx}.png')
(here/'wrecks.json').write_text(json.dumps(dict(assets=arrangements,columns=['Salvage index','x','y','z','yaw','scale'])))
