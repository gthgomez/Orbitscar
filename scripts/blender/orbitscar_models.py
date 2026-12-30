"""
Orbitscar Blender model + sprite export (First Light 2.0, P1/P2).

Deterministic generation script — this file is the editable master. Rebuild:
  blender -b --factory-startup -noaudio --python scripts/blender/orbitscar_models.py -- <outdir>

Models are chunky low-poly assemblies (beveled boxes/cylinders) with a small
material palette (ivory ceramic, slate, gunmetal, ochre, rust, turquoise/amber
emission), a single upper-left sun key + warm fill, orthographic camera on a
transparent film with a shadow-catcher ground plane. Buildings render at 62deg
elevation (fronts toward the camera, -Y); units at 78deg (near top-down so
in-plane sprite rotation toward a target stays readable).

Animatable parts are modelled and rendered as separate sprite layers with the
same camera/framing: relay core+halo, arc/scatter/snare tracking heads, and
walker leg poses A/B. Extractor pistons render retracted/extended frames.
Front of every model faces -Y (toward the camera at rest pose).
"""
import bpy
import math
import os
import sys
from mathutils import Vector

OUT = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "/tmp/orbitscar-blender-out"
os.makedirs(OUT, exist_ok=True)
RES = 384
SAMPLES = 24

# ---------------------------------------------------------------- materials
def mat(name, color, roughness=0.55, metallic=0.0, emission=None, emission_strength=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emission is not None:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return m

IVORY = SLATE = GUN = STEEL = OCHRE = RUST = RUBBER = TURQ = AMBER = RED_EYE = None

# ---------------------------------------------------------------- primitives
def _finish(obj, material, bevel=0.0):
    if material:
        obj.data.materials.append(material)
    if bevel > 0:
        mod = obj.modifiers.new("bev", "BEVEL")
        mod.width = bevel
        mod.segments = 2
    return obj

def box(name, loc, dims, material, rot=(0, 0, 0), bevel=0.04):
    bpy.ops.mesh.primitive_cube_add(location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.dimensions = dims
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    w = min(bevel, min(dims) * 0.3)
    return _finish(obj, material, w)

def cyl(name, loc, radius, depth, material, rot=(0, 0, 0), vertices=24):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    return _finish(obj, material)

def cone(name, loc, r1, depth, material, rot=(0, 0, 0), vertices=24):
    bpy.ops.mesh.primitive_cone_add(vertices=vertices, radius1=r1, radius2=0.0, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    return _finish(obj, material)

def sphere(name, loc, radius, material, scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=radius, location=loc, segments=24, ring_count=16)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return _finish(obj, material)

def torus(name, loc, major, minor, material, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor, major_segments=28, minor_segments=10, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    return _finish(obj, material)

def look_at(obj, target):
    direction = Vector(target) - obj.location
    obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()

# ---------------------------------------------------------------- scene setup
def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = SAMPLES
    scene.cycles.use_denoising = True
    scene.cycles.device = "CPU"
    scene.render.resolution_x = RES
    scene.render.resolution_y = RES
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    world = bpy.data.worlds.new("World")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs[0].default_value = (0.03, 0.07, 0.10, 1.0)
    bg.inputs[1].default_value = 0.55
    return scene

def add_camera_and_lights(elevation_deg, ortho_scale, target=(0, 0, 0.9), azimuth_deg=24):
    elev = math.radians(elevation_deg)
    az = math.radians(azimuth_deg)  # east of south: models seen front-right, as in the asset study
    dist = 14.0
    offset = Vector((math.cos(elev) * math.sin(az), -math.cos(elev) * math.cos(az), math.sin(elev))) * dist
    cam_data = bpy.data.cameras.new("Cam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = ortho_scale
    cam_data.clip_end = 60
    cam = bpy.data.objects.new("Cam", cam_data)
    bpy.context.scene.collection.objects.link(cam)
    cam.location = Vector(target) + offset
    look_at(cam, target)
    bpy.context.scene.camera = cam
    # Upper-left key sun (north-west above), warm low fill from the south.
    sun_data = bpy.data.lights.new("Key", "SUN")
    sun_data.energy = 3.6
    sun_data.color = (1.0, 0.94, 0.82)
    sun = bpy.data.objects.new("Key", sun_data)
    bpy.context.scene.collection.objects.link(sun)
    sun.location = (-4, 2, 14)
    look_at(sun, (0, 0, 0))
    fill_data = bpy.data.lights.new("Fill", "AREA")
    fill_data.energy = 260
    fill_data.color = (1.0, 0.72, 0.42)
    fill_data.shape = "RECTANGLE"
    fill_data.size = 7
    fill_data.size_y = 4
    fill = bpy.data.objects.new("Fill", fill_data)
    bpy.context.scene.collection.objects.link(fill)
    try:
        fill_data.cycles.cast_shadow = False
    except Exception:
        pass
    fill.location = (4, -8, 2.5)
    look_at(fill, (0, 0, 1))
    # Shadow catcher ground.
    bpy.ops.mesh.primitive_plane_add(size=30, location=(0, 0, 0))
    ground = bpy.context.active_object
    ground.name = "shadow_catcher"
    ground.is_shadow_catcher = True
    return ground

def render_variant(objects_by_part, visible_parts, filename):
    """Render only objects whose part is in visible_parts ('all' = every part)."""
    for part, objs in objects_by_part.items():
        show = visible_parts == "all" or part in visible_parts
        for obj in objs:
            obj.hide_render = not show
    bpy.context.scene.render.filepath = os.path.join(OUT, filename)
    bpy.ops.render.render(write_still=True)
    print(f"RENDERED {filename} parts={visible_parts}")

def clear_objects():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()

# ---------------------------------------------------------------- assets
FRONT = -1  # models face -Y (toward the rest-pose camera)

def build_relay():
    parts = {"base": [], "core": []}
    p = parts["base"]
    p.append(cyl("relay_plinth_l", (0, 0, 0.28), 1.7, 0.56, SLATE, vertices=8))
    p.append(cyl("relay_plinth_u", (0, 0, 0.72), 1.38, 0.36, IVORY, vertices=8))
    for angle in (45, 135, 225, 315):
        a = math.radians(angle)
        p.append(box(f"relay_armor{angle}", (math.cos(a) * 1.28, math.sin(a) * 1.28, 0.98), (0.85, 0.85, 0.55), IVORY, rot=(0, 0, a + math.pi / 4)))
    p.append(box("relay_door", (0.55, FRONT * 1.28, 0.75), (0.62, 0.18, 0.8), GUN))
    p.append(box("relay_door_light", (0.55, FRONT * 1.4, 1.05), (0.4, 0.06, 0.1), AMBER))
    for sx in (-1, 1):
        p.append(box(f"relay_hazard{sx}", (sx * 1.05, FRONT * 1.18, 0.3), (0.62, 0.3, 0.22), OCHRE, rot=(0, 0, sx * 0.5)))
    p.append(cyl("relay_socket", (0, 0, 1.22), 0.62, 0.5, GUN))
    # Antenna mast at the back-left with amber tip.
    p.append(cyl("relay_mast", (-1.05, 0.95, 1.7), 0.05, 1.9, GUN))
    p.append(sphere("relay_mast_tip", (-1.05, 0.95, 2.72), 0.09, AMBER))
    p.append(box("relay_mast_bar", (-1.05, 0.95, 2.25), (0.55, 0.05, 0.05), STEEL))
    p.append(cone("relay_dish", (-0.78, 0.95, 2.45), 0.32, 0.22, STEEL, rot=(math.radians(65), 0, 0)))
    c = parts["core"]
    c.append(sphere("relay_core", (0, 0, 1.72), 0.52, TURQ))
    ring = torus("relay_core_cage", (0, 0, 1.72), 0.56, 0.05, GUN, rot=(math.radians(90), 0, 0))
    c.append(ring)
    # Split halo: two segmented arcs in the XZ plane around the core, gap at top.
    cz, radius = 1.72, 1.3
    tilt = math.radians(-55)  # top of the ring leans away from camera so its face meets the 62deg camera axis
    from mathutils import Matrix as _M
    for start, end in ((102, 238), (-58, 78)):
        steps = 6
        for i in range(steps + 1):
            theta = math.radians(start + (end - start) * i / steps)
            loc = (math.cos(theta) * radius, -math.sin(theta) * radius * math.sin(tilt), cz + math.sin(theta) * radius * math.cos(tilt))
            seg = box(f"halo_{start}_{i}", loc, (0.62, 0.3, 0.46), SLATE if i % 2 else IVORY)
            tangent = Vector((-math.sin(theta), -math.cos(theta) * math.sin(tilt), math.cos(theta) * math.cos(tilt))).normalized()
            radial = Vector((math.cos(theta), -math.sin(theta) * math.sin(tilt), math.sin(theta) * math.cos(tilt))).normalized()
            normal = tangent.cross(radial).normalized()
            radial2 = normal.cross(tangent).normalized()
            basis = _M.Identity(4)
            basis.col[0][:3] = tangent; basis.col[1][:3] = normal; basis.col[2][:3] = radial2
            seg.rotation_euler = basis.to_euler()
            c.append(seg)
    return parts

def build_arc_projector():
    parts = {"base": [], "head": []}
    p = parts["base"]
    p.append(cyl("arc_base_l", (0, 0, 0.22), 1.15, 0.44, SLATE, vertices=8))
    p.append(cyl("arc_base_u", (0, 0, 0.62), 0.85, 0.4, IVORY, vertices=8))
    for sx in (-1, 1):
        p.append(box(f"arc_foot{sx}", (sx * 0.95, 0, 0.3), (0.55, 0.9, 0.42), IVORY))
        p.append(box(f"arc_foot_light{sx}", (sx * 0.95, FRONT * 0.48, 0.42), (0.3, 0.06, 0.12), AMBER))
    p.append(cyl("arc_pivot", (0, 0, 1.0), 0.38, 0.55, GUN))
    h = parts["head"]
    h.append(box("arc_yoke", (0, 0, 1.32), (1.15, 0.55, 0.35), SLATE))
    for sx in (-1, 1):
        h.append(box(f"arc_prong{sx}", (sx * 0.72, 0, 2.2), (0.4, 0.55, 2.0), IVORY, rot=(0, sx * math.radians(-18), 0)))
        h.append(box(f"arc_prong_tip{sx}", (sx * 0.98, 0, 3.18), (0.34, 0.5, 0.42), OCHRE, rot=(0, sx * math.radians(-18), 0)))
        h.append(box(f"arc_prong_face{sx}", (sx * 0.6, FRONT * 0.3, 2.3), (0.22, 0.08, 1.2), OCHRE, rot=(0, sx * math.radians(-18), 0)))
        h.append(cyl(f"arc_axle{sx}", (sx * 0.62, 0, 1.42), 0.17, 0.22, GUN, rot=(0, math.radians(90), 0)))
    h.append(cyl("arc_emitter", (0, 0, 3.05), 0.085, 1.55, TURQ, rot=(0, math.radians(90), 0)))
    return parts

def build_scatter_coil():
    parts = {"base": [], "head": []}
    p = parts["base"]
    p.append(cyl("scatter_base", (0, 0, 0.3), 0.85, 0.6, SLATE, vertices=8))
    p.append(cyl("scatter_collar", (0, 0, 0.72), 0.62, 0.3, IVORY, vertices=12))
    p.append(box("scatter_base_light", (0, FRONT * 0.8, 0.42), (0.4, 0.08, 0.14), AMBER))
    h = parts["head"]
    h.append(cyl("scatter_drum", (0, 0, 1.18), 0.58, 0.72, RUST, rot=(math.radians(90), 0, 0)))
    h.append(cyl("scatter_hub", (0, FRONT * 0.42, 1.18), 0.3, 0.2, GUN, rot=(math.radians(90), 0, 0)))
    for i in range(6):
        a = math.radians(i * 60 + 30)
        loc = (math.cos(a) * 0.36, FRONT * 0.62, 1.18 + math.sin(a) * 0.36)
        h.append(cyl(f"scatter_barrel{i}", loc, 0.075, 0.55, STEEL, rot=(math.radians(90), 0, 0)))
        tip = (math.cos(a) * 0.36, FRONT * 0.95, 1.18 + math.sin(a) * 0.36)
        h.append(cyl(f"scatter_muzzle{i}", tip, 0.09, 0.12, GUN, rot=(math.radians(90), 0, 0)))
    return parts

def build_snare():
    parts = {"base": [], "head": []}
    p = parts["base"]
    p.append(box("snare_frame", (0, 0, 0.3), (2.7, 1.35, 0.4), SLATE))
    p.append(box("snare_deck", (0, 0, 0.55), (2.4, 1.1, 0.14), IVORY))
    for sx in (-1.0, -0.34, 0.34, 1.0):
        p.append(box(f"snare_bar{sx}", (sx, 0, 0.66), (0.12, 1.0, 0.12), GUN))
    for sx in (-1, 1):
        p.append(box(f"snare_lamp{sx}", (sx * 1.2, FRONT * 0.62, 0.5), (0.28, 0.1, 0.16), TURQ))
    p.append(cyl("snare_mast", (0, 0.1, 1.15), 0.16, 1.1, GUN))
    h = parts["head"]
    h.append(cone("snare_dish", (0, FRONT * 0.1, 1.95), 0.85, 0.45, IVORY, rot=(math.radians(38), 0, 0)))
    h.append(sphere("snare_tip", (0, FRONT * 0.32, 2.18), 0.13, TURQ))
    h.append(torus("snare_rim", (0, FRONT * 0.18, 2.02), 0.62, 0.05, GUN, rot=(math.radians(52), 0, 0)))
    for i in range(6):
        a = math.radians(i * 60)
        h.append(sphere(f"snare_rim_lamp{i}", (math.cos(a) * 0.62, FRONT * 0.18 - math.sin(a) * 0.05, 2.02 + abs(math.sin(a)) * 0.0), 0.055, TURQ))
    return parts

def build_extractor(extended=False):
    parts = {"body": []}
    p = parts["body"]
    p.append(box("ext_chassis", (0, 0.15, 0.62), (2.3, 1.5, 0.55), SLATE))
    p.append(box("ext_cab", (-0.75, FRONT * 0.35, 1.05), (0.8, 0.7, 0.5), IVORY))
    p.append(box("ext_cab_glass", (-0.75, FRONT * 0.68, 1.12), (0.6, 0.08, 0.28), GUN))
    p.append(box("ext_cab_light", (-0.75, FRONT * 0.72, 0.92), (0.34, 0.06, 0.1), AMBER))
    for sx in (-1, 1):
        p.append(box(f"ext_tread{sx}", (sx * 1.05, 0.1, 0.28), (0.5, 2.0, 0.5), RUBBER))
        for wy in (-0.55, 0.05, 0.65):
            p.append(cyl(f"ext_wheel{sx}_{wy}", (sx * 1.32, wy, 0.28), 0.17, 0.08, STEEL, rot=(0, math.radians(90), 0)))
    rod_len = 1.15 if extended else 0.72
    for sx in (-0.52, 0.52):
        tilt = math.radians(-38)
        p.append(cyl(f"ext_piston{sx}", (sx, FRONT * 0.55, 1.12), 0.24, 1.35, OCHRE, rot=(tilt, 0, 0)))
        p.append(cyl(f"ext_rod{sx}", (sx, FRONT * (0.95 + rod_len * 0.18), 0.78 - rod_len * 0.16), 0.11, rod_len, STEEL, rot=(tilt, 0, 0)))
        p.append(box(f"ext_foot{sx}", (sx, FRONT * (1.25 + rod_len * 0.22), 0.16), (0.55, 0.7, 0.2), GUN))
    p.append(torus("ext_hose", (0.35, 0.55, 1.15), 0.42, 0.09, RUBBER, rot=(math.radians(90), 0, 0.4)))
    p.append(cyl("ext_stack", (0.85, 0.5, 1.15), 0.11, 0.7, GUN))
    return parts

def build_cradle():
    parts = {"body": []}
    p = parts["body"]
    p.append(box("cradle_floor", (0, 0, 0.3), (2.5, 2.1, 0.35), SLATE))
    p.append(box("cradle_back", (0, 0.95, 1.15), (2.5, 0.3, 1.9), IVORY))
    for sx in (-1, 1):
        p.append(box(f"cradle_side{sx}", (sx * 1.12, 0.1, 1.0), (0.28, 1.9, 1.6), IVORY))
        p.append(box(f"cradle_side_lamp{sx}", (sx * 0.96, FRONT * 0.5, 1.45), (0.07, 0.5, 0.12), AMBER))
        p.append(box(f"cradle_hazard{sx}", (sx * 1.12, FRONT * 0.95, 0.55), (0.3, 0.12, 0.7), OCHRE))
    for i, (ry, dz) in enumerate(((-0.55, 1.78), (0.05, 1.95), (0.65, 1.78))):
        p.append(box(f"cradle_roof{i}", (0, ry, dz), (2.5, 0.62, 0.2), IVORY))
    p.append(box("cradle_ramp", (0, FRONT * 1.45, 0.22), (1.7, 1.1, 0.14), STEEL, rot=(math.radians(-16), 0, 0)))
    p.append(box("cradle_crate1", (-0.55, 0.45, 0.75), (0.7, 0.7, 0.6), OCHRE))
    p.append(box("cradle_crate2", (0.5, 0.55, 0.65), (0.55, 0.55, 0.42), GUN))
    p.append(cyl("cradle_tank", (-0.8, 0.6, 1.0), 0.2, 0.9, STEEL))
    p.append(box("cradle_back_lamp", (0, 0.78, 1.6), (1.5, 0.08, 0.14), AMBER))
    return parts

def leg_pair(prefix, hip_z, phase_a, mats):
    """Two bent legs; phase_a = left thigh angle (rad, +forward=-Y), right mirrored."""
    out = []
    thigh, shin = 0.58, 0.58
    for side, phase in ((-1, phase_a), (1, -phase_a)):
        hx = side * 0.52
        thigh_ang = phase
        knee = (hx, -math.sin(thigh_ang) * thigh, hip_z - math.cos(thigh_ang) * thigh)
        shin_ang = thigh_ang * 0.4 - (0.55 if phase > 0 else -0.15)
        foot = (hx, knee[1] - math.sin(shin_ang) * shin, max(0.09, knee[2] - math.cos(shin_ang) * shin))
        mid1 = (hx, knee[1] / 2 + 0 * 1, (hip_z + knee[2]) / 2)
        out.append(box(f"{prefix}_thigh{side}", mid1, (0.3, 0.34, thigh + 0.12), mats[0], rot=(-thigh_ang, 0, 0)))
        mid2 = ((knee[0] + foot[0]) / 2, (knee[1] + foot[1]) / 2, (knee[2] + foot[2]) / 2)
        out.append(box(f"{prefix}_shin{side}", mid2, (0.26, 0.3, shin + 0.1), mats[1], rot=(-shin_ang, 0, 0)))
        out.append(box(f"{prefix}_knee{side}", (knee[0], knee[1] - 0.1, knee[2]), (0.34, 0.18, 0.24), OCHRE))
        out.append(box(f"{prefix}_foot{side}", (foot[0], foot[1] - 0.08, 0.08), (0.36, 0.55, 0.16), GUN))
    return out

def build_rigger(phase=0.45):
    parts = {"body": [], "legs": []}
    parts["legs"] = leg_pair("rig", 1.02, phase, (IVORY, SLATE))
    p = parts["body"]
    p.append(box("rig_hips", (0, 0, 1.12), (0.95, 0.7, 0.4), SLATE))
    p.append(box("rig_torso", (0, 0, 1.62), (1.08, 0.78, 0.85), IVORY))
    p.append(box("rig_chest", (0, FRONT * 0.42, 1.68), (0.8, 0.1, 0.6), SLATE))
    p.append(box("rig_eye", (0, FRONT * 0.48, 1.86), (0.44, 0.06, 0.12), AMBER))
    p.append(box("rig_chestlight", (0, FRONT * 0.48, 1.5), (0.2, 0.06, 0.2), TURQ))
    for sx in (-1, 1):
        p.append(box(f"rig_shoulder{sx}", (sx * 0.68, 0, 1.92), (0.42, 0.62, 0.5), IVORY, rot=(0, 0, sx * 0.18)))
        p.append(box(f"rig_shoulder_stripe{sx}", (sx * 0.68, FRONT * 0.3, 2.02), (0.44, 0.08, 0.14), OCHRE))
        p.append(box(f"rig_arm{sx}", (sx * 0.82, FRONT * 0.12, 1.42), (0.28, 0.34, 0.75), SLATE, rot=(math.radians(14), 0, sx * 0.15)))
        p.append(box(f"rig_claw{sx}", (sx * 0.88, FRONT * 0.3, 1.0), (0.3, 0.34, 0.22), GUN))
    p.append(cyl("rig_spool", (0, 0.52, 1.78), 0.3, 0.7, GUN, rot=(0, math.radians(90), 0)))
    p.append(cyl("rig_spool_hub", (0, 0.54, 1.78), 0.14, 0.82, OCHRE, rot=(0, math.radians(90), 0)))
    p.append(cyl("rig_antenna", (0.38, 0.3, 2.35), 0.03, 0.7, GUN))
    return parts

def build_marksman():
    parts = {"body": []}
    p = parts["body"]
    # Stationary stride: front leg bent forward, rear leg extended back.
    p.append(box("pm_leg_f_thigh", (-0.22, FRONT * 0.22, 0.72), (0.2, 0.28, 0.62), IVORY, rot=(math.radians(-28), 0, 0)))
    p.append(box("pm_leg_f_shin", (-0.22, FRONT * 0.42, 0.3), (0.18, 0.24, 0.55), SLATE, rot=(math.radians(8), 0, 0)))
    p.append(box("pm_leg_f_foot", (-0.22, FRONT * 0.5, 0.07), (0.24, 0.42, 0.13), GUN))
    p.append(box("pm_leg_b_thigh", (0.24, 0.3, 0.7), (0.2, 0.28, 0.66), IVORY, rot=(math.radians(30), 0, 0)))
    p.append(box("pm_leg_b_shin", (0.24, 0.52, 0.28), (0.18, 0.24, 0.6), SLATE, rot=(math.radians(36), 0, 0)))
    p.append(box("pm_leg_b_foot", (0.24, 0.72, 0.07), (0.24, 0.42, 0.13), GUN))
    p.append(box("pm_torso", (0, FRONT * 0.05, 1.38), (0.78, 0.52, 0.85), IVORY, rot=(math.radians(-8), 0, 0)))
    p.append(box("pm_pack", (0, 0.32, 1.45), (0.5, 0.22, 0.6), OCHRE))
    p.append(sphere("pm_head", (0, FRONT * 0.12, 1.95), 0.21, IVORY))
    p.append(box("pm_visor", (0, FRONT * 0.3, 1.98), (0.3, 0.06, 0.09), TURQ))
    p.append(cyl("pm_antenna", (0.14, 0.05, 2.3), 0.025, 0.55, GUN))
    # Long rifle held forward (-Y), cyan power cell along the barrel.
    p.append(box("pm_rifle_body", (0.18, FRONT * 0.55, 1.52), (0.16, 0.85, 0.2), GUN))
    p.append(cyl("pm_rifle_barrel", (0.18, FRONT * 1.25, 1.56), 0.045, 0.85, STEEL, rot=(math.radians(90), 0, 0)))
    p.append(box("pm_rifle_cell", (0.18, FRONT * 0.62, 1.44), (0.1, 0.5, 0.08), TURQ))
    p.append(box("pm_arm_r", (0.38, FRONT * 0.25, 1.42), (0.16, 0.3, 0.55), SLATE, rot=(math.radians(-38), 0, 0)))
    p.append(box("pm_arm_l", (-0.3, FRONT * 0.4, 1.38), (0.16, 0.3, 0.5), SLATE, rot=(math.radians(-52), 0, 0)))
    p.append(box("pm_shoulder", (0.36, 0, 1.72), (0.3, 0.4, 0.35), OCHRE))
    return parts

def build_hauler():
    parts = {"body": []}
    p = parts["body"]
    p.append(box("ha_chassis", (0, 0.1, 0.62), (1.35, 2.5, 0.45), SLATE))
    for sx in (-1, 1):
        p.append(box(f"ha_tread{sx}", (sx * 0.78, 0.05, 0.42), (0.34, 2.6, 0.62), RUBBER))
        for wy in (-0.85, -0.1, 0.65):
            p.append(cyl(f"ha_wheel{sx}_{wy}", (sx * 0.98, wy, 0.42), 0.24, 0.1, STEEL, rot=(0, math.radians(90), 0)))
    # Cab at the front (-Y), open cargo bed behind (+Y).
    p.append(box("ha_cab", (0, FRONT * 0.95, 1.12), (1.25, 0.8, 0.75), IVORY))
    p.append(box("ha_windshield", (0, FRONT * 1.32, 1.28), (0.95, 0.1, 0.4), GUN, rot=(math.radians(12), 0, 0)))
    p.append(box("ha_hood", (0, FRONT * 1.35, 0.85), (1.15, 0.45, 0.3), RUST))
    for sx in (-1, 1):
        p.append(box(f"ha_headlight{sx}", (sx * 0.42, FRONT * 1.6, 0.88), (0.2, 0.07, 0.16), AMBER))
    p.append(box("ha_bumper", (0, FRONT * 1.62, 0.55), (1.3, 0.14, 0.3), GUN))
    bed_y = 0.62
    for sx in (-1, 1):
        p.append(box(f"ha_bed_side{sx}", (sx * 0.62, bed_y, 1.15), (0.12, 1.5, 0.75), RUST))
    p.append(box("ha_bed_back", (0, bed_y + 0.72, 1.15), (1.36, 0.12, 0.75), RUST))
    p.append(box("ha_bed_floor", (0, bed_y, 0.88), (1.3, 1.55, 0.12), GUN))
    p.append(box("ha_cargo1", (-0.25, bed_y - 0.25, 1.2), (0.6, 0.6, 0.55), OCHRE))
    p.append(box("ha_cargo2", (0.3, bed_y + 0.35, 1.15), (0.5, 0.5, 0.45), STEEL))
    p.append(torus("ha_spare_tire", (0.25, bed_y - 0.3, 1.45), 0.26, 0.1, RUBBER, rot=(0, 0, 0)))
    p.append(cyl("ha_exhaust", (0.62, FRONT * 0.5, 1.35), 0.07, 0.9, GUN))
    return parts

def build_ram_walker(phase=0.4):
    parts = {"body": [], "legs": []}
    legs = []
    thigh, shin = 0.75, 0.75
    for sx, sy, ph in ((-0.62, -0.35, phase), (0.62, -0.35, -phase), (-0.62, 0.45, -phase), (0.62, 0.45, phase)):
        hip = (sx, sy, 1.25)
        knee = (sx, sy - math.sin(ph) * thigh, 1.25 - math.cos(ph) * thigh)
        shin_ang = ph * 0.3 - (0.5 if ph > 0 else -0.1)
        foot_y = knee[1] - math.sin(shin_ang) * shin
        legs.append(box(f"ram_thigh{sx}_{sy}", ((hip[0] + knee[0]) / 2, (hip[1] + knee[1]) / 2, (hip[2] + knee[2]) / 2), (0.36, 0.42, thigh + 0.15), SLATE, rot=(-ph, 0, 0)))
        legs.append(box(f"ram_shin{sx}_{sy}", (knee[0], (knee[1] + foot_y) / 2, (knee[2] + 0.3) / 2), (0.3, 0.36, shin + 0.12), IVORY, rot=(-shin_ang, 0, 0)))
        legs.append(box(f"ram_foot{sx}_{sy}", (sx, foot_y - 0.1, 0.09), (0.46, 0.7, 0.18), GUN))
    parts["legs"] = legs
    p = parts["body"]
    p.append(box("ram_torso", (0, 0.05, 1.78), (1.55, 1.25, 0.95), IVORY))
    p.append(box("ram_chest", (0, FRONT * 0.66, 1.72), (1.25, 0.12, 0.75), RUST))
    p.append(box("ram_head", (0, FRONT * 0.55, 2.32), (0.7, 0.6, 0.45), SLATE))
    p.append(box("ram_eye", (0, FRONT * 0.88, 2.36), (0.45, 0.07, 0.12), RED_EYE))
    p.append(cone("ram_horn", (0, FRONT * 1.05, 1.35), 0.3, 0.9, STEEL, rot=(math.radians(-90), 0, 0)))
    p.append(box("ram_turret", (0.2, 0.25, 2.32), (0.65, 0.7, 0.4), OCHRE))
    p.append(cyl("ram_cannon", (0.2, FRONT * 0.35, 2.38), 0.09, 0.9, GUN, rot=(math.radians(90), 0, 0)))
    for sx in (-0.55, 0.55):
        p.append(cyl(f"ram_exhaust{sx}", (sx, 0.62, 2.2), 0.11, 0.75, GUN))
    return parts

def build_needle():
    parts = {"body": []}
    p = parts["body"]
    p.append(cone("nd_body", (0, 0.1, 0.85), 0.34, 1.7, IVORY, rot=(math.radians(90), 0, 0)))
    p.append(cyl("nd_core", (0, 0.55, 0.85), 0.2, 0.5, RUST, rot=(math.radians(90), 0, 0)))
    p.append(sphere("nd_eye", (0, FRONT * 0.55, 0.7), 0.11, RED_EYE))
    for rz in (0, 120, 240):
        a = math.radians(rz)
        p.append(box(f"nd_fin{rz}", (math.cos(a) * 0.42, 0.72, 0.85 + math.sin(a) * 0.42), (0.55, 0.5, 0.07), OCHRE, rot=(0, 0, a)))
    for sx in (-1, 1):
        p.append(cyl(f"nd_pod{sx}", (sx * 0.42, 0.15, 0.85), 0.09, 0.8, GUN, rot=(math.radians(90), 0, 0)))
        p.append(box(f"nd_pod_tip{sx}", (sx * 0.42, FRONT * 0.32, 0.85), (0.16, 0.18, 0.16), AMBER))
    return parts

# ---------------------------------------------------------------- build all
ASSETS = [
    # name, builder, elevation, ortho_scale, target, variants: (suffix, visible_parts or pose)
    ("command-relay", build_relay, 62, 4.3, (0, 0, 1.1), [("", "all"), ("-base", {"base"}), ("-core", {"core"})]),
    ("arc-projector", build_arc_projector, 62, 3.9, (0, 0, 1.05), [("", "all"), ("-base", {"base"}), ("-head", {"head"})]),
    ("scatter-coil", build_scatter_coil, 62, 2.7, (0, 0, 1.18), [("", "all"), ("-base", {"base"}), ("-head", {"head"})]),
    ("snare-lattice", build_snare, 62, 3.9, (0, 0, 1.55), [("", "all"), ("-base", {"base"}), ("-head", {"head"})]),
    ("matter-extractor", None, 62, 3.9, (0, 0, 0.8), None),  # poses handled below
    ("drop-cradle", build_cradle, 62, 4.0, (0, 0, 0.9), [("", "all")]),
    ("line-rigger", None, 68, 3.1, (0, 0, 1.0), None),
    ("pulse-marksman", build_marksman, 72, 2.7, (0, 0, 1.0), [("", "all")]),
    ("salvage-hauler", build_hauler, 78, 4.2, (0, 0, 0.8), [("", "all")]),
    ("ram-walker", None, 68, 4.3, (0, 0, 1.1), None),
    ("needle-drone", build_needle, 72, 2.6, (0, 0, 0.85), [("", "all")]),
]

AZIMUTH = {"arc-projector": 3, "command-relay": 18}
FILTER = set(sys.argv[sys.argv.index("--") + 2].split(",")) if len(sys.argv) > sys.argv.index("--") + 2 else None
scene = reset_scene()
IVORY = mat("ivory_ceramic", (0.64, 0.60, 0.49), 0.5, 0.05)
SLATE = mat("cold_slate", (0.16, 0.21, 0.24), 0.6, 0.35)
GUN = mat("gunmetal", (0.07, 0.08, 0.09), 0.38, 0.75)
STEEL = mat("worn_steel", (0.45, 0.48, 0.50), 0.42, 0.8)
OCHRE = mat("ochre_paint", (0.86, 0.47, 0.08), 0.52, 0.08)
RUST = mat("rust_red", (0.58, 0.20, 0.14), 0.58, 0.1)
RUBBER = mat("rubber", (0.04, 0.04, 0.05), 0.92, 0.0)
TURQ = mat("turquoise_core", (0.05, 0.5, 0.48), 0.3, 0.0, emission=(0.1, 0.95, 0.85), emission_strength=3.2)
AMBER = mat("amber_light", (0.6, 0.3, 0.03), 0.4, 0.0, emission=(1.0, 0.62, 0.16), emission_strength=2.4)
RED_EYE = mat("red_eye", (0.5, 0.05, 0.04), 0.4, 0.0, emission=(1.0, 0.18, 0.1), emission_strength=2.0)
for name, builder, elevation, ortho, target, variants in ASSETS:
    if FILTER and name not in FILTER:
        continue
    clear_objects()
    ground = add_camera_and_lights(elevation, ortho, target, AZIMUTH.get(name, 24))
    if name == "matter-extractor":
        parts = build_extractor(extended=False)
        render_variant(parts, "all", "matter-extractor.png")
        clear_objects()
        ground = add_camera_and_lights(elevation, ortho, target, AZIMUTH.get(name, 24))
        parts = build_extractor(extended=True)
        render_variant(parts, "all", "matter-extractor-extended.png")
    elif name == "line-rigger":
        parts = build_rigger(phase=0.45)
        render_variant(parts, "all", "line-rigger.png")
        clear_objects()
        ground = add_camera_and_lights(elevation, ortho, target, AZIMUTH.get(name, 24))
        parts = build_rigger(phase=-0.45)
        render_variant(parts, "all", "line-rigger-pose-b.png")
    elif name == "ram-walker":
        parts = build_ram_walker(phase=0.4)
        render_variant(parts, "all", "ram-walker.png")
        clear_objects()
        ground = add_camera_and_lights(elevation, ortho, target, AZIMUTH.get(name, 24))
        parts = build_ram_walker(phase=-0.4)
        render_variant(parts, "all", "ram-walker-pose-b.png")
    else:
        parts = builder()
        for suffix, visible in variants:
            render_variant(parts, visible, f"{name}{suffix}.png")
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, f"{name}.blend"))
    print(f"ASSET {name} done")

print(f"ALL DONE -> {OUT}")
