"""AGES world helpers used by the OrbitScar Blender generators."""
import bpy
from mathutils import Vector

op = bpy.ops



def studio(w, h, eye, center, scale):
    op.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.samples = 14
    s.cycles.device = 'CPU'
    s.cycles.use_denoising = False
    s.cycles.max_bounces = 1
    s.render.film_transparent = True
    s.render.resolution_x, s.render.resolution_y = w, h
    s.render.resolution_percentage = 100
    s.render.image_settings.color_mode = 'RGBA'
    s.view_settings.view_transform = 'Standard'
    s.world = bpy.data.worlds.new('Overcast')
    s.world.color = (.53, .61, .68)
    op.object.camera_add(location=eye)
    s.camera = bpy.context.object
    s.camera.data.type = 'ORTHO'
    s.camera.data.ortho_scale = scale
    s.camera.rotation_euler = (Vector(center) - s.camera.location).to_track_quat('-Z', 'Y').to_euler()
    op.object.light_add(type='SUN', location=(-4, -3, 6))
    sun = bpy.context.object
    sun.rotation_euler = Vector((.5, .8, -1)).to_track_quat('-Z','Y').to_euler()
    sun.data.energy = 3.25
    sun.data.color = (1, .9, .77)
    sun.data.angle = .15
    return s


def material(code):
    existing = bpy.data.materials.get(code)
    if existing:
        return existing
    mat = bpy.data.materials.new(code)
    mat.diffuse_color = [((v / 255 + .055) / 1.055) ** 2.4 for v in bytes.fromhex(code)] + [1.]
    mat.roughness = .84
    return mat


def mesh(name, vertices, faces, codes, slots=None):
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices, [], faces)
    data.update()
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    for c in codes:
        data.materials.append(material(c))
    if slots is not None:
        for p, slot in zip(data.polygons, slots, strict=True):
            p.material_index = slot
    return obj


def draw(s, path):
    s.render.filepath = str(path)
    op.render.render(write_still=True)


def snapshot(path):
    op.wm.save_as_mainfile(filepath=str(path), compress=True)
