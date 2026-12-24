"""Path-traces what a chair sees: 250° round, −75° to +48° high, with one light group each for lamps, neon and city.
usage: pano.py seat|centre|none width samples [mesh]     writes .cache/pano/<seat>.exr (and the raw room mesh)"""
import math, os, sys, time
import bpy
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit as K
import scene as R

who, w, spp = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
OUT = os.environ.get('PANO', os.path.join(K.CACHE, 'pano'))
os.makedirs(OUT, exist_ok=True)
t = time.time()
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.world = bpy.data.worlds.new('w')
sc.world.use_nodes = True
sc.world.node_tree.nodes['Background'].inputs[1].default_value = 0.0
R.build(os.path.join(R.PR, 'city.png'))
print('built', round(time.time() - t, 1), flush=True)

if 'mesh' in sys.argv:
    dg = bpy.context.evaluated_depsgraph_get()
    V, F, n = [], [], 0
    skip = ('street', 'rail glass')
    for o in sc.objects:
        if o.type not in ('MESH', 'CURVE', 'FONT') or not o.visible_camera or o.get('fine'):
            continue
        if any(m and (m.name in skip or m.name.startswith(('guest eye', 'guest metal', 'candle', 'button'))) for m in o.data.materials):
            continue
        e = o.evaluated_get(dg)
        m = e.to_mesh()
        if m is None or not len(m.polygons):
            continue
        m.calc_loop_triangles()
        v = np.empty(len(m.vertices) * 3, np.float32)
        m.vertices.foreach_get('co', v)
        f = np.empty(len(m.loop_triangles) * 3, np.int32)
        m.loop_triangles.foreach_get('vertices', f)
        v = v.reshape(-1, 3)
        M = np.array(o.matrix_world)
        v = v @ M[:3, :3].T + M[:3, 3]
        V.append(v.astype(np.float32)); F.append(f + n); n += len(v)
        e.to_mesh_clear()
    V, F = np.concatenate(V), np.concatenate(F).astype(np.uint32)
    V.tofile(f'{OUT}/room.pos'); F.tofile(f'{OUT}/room.idx')
    print('mesh', len(V), 'vertices', len(F) // 3, 'triangles', flush=True)
    if who == 'none':
        sys.exit()

SEAT = {'0': ((0, -0.908, 1.357), 0), '1': ((-0.908, 0, 1.357), -90), '2': ((0, 0.908, 1.357), 180), '3': ((0.908, 0, 1.357), 90), 'centre': ((0, 0, 1.0), 0)}
eye, yaw = SEAT[who]
full = who == 'centre'
c = bpy.data.cameras.new('c')
cam = bpy.data.objects.new('c', c)
sc.collection.objects.link(cam)
sc.camera = cam
cam.location, cam.rotation_euler = eye, (math.pi / 2, 0, math.radians(yaw))
c.type, c.panorama_type, c.clip_start = 'PANO', 'EQUIRECTANGULAR', 0.02
az, lo, hi = (180, -90, 90) if full else (125, -75, 48)
c.longitude_min, c.longitude_max = math.radians(-az), math.radians(az)
c.latitude_min, c.latitude_max = math.radians(lo), math.radians(hi)
r = sc.render
r.engine, r.resolution_x, r.resolution_y = 'CYCLES', w, round(w * (hi - lo) / (2 * az))
cy = sc.cycles
cy.device, cy.samples, cy.use_adaptive_sampling, cy.adaptive_threshold, cy.adaptive_min_samples = 'CPU', spp, True, 0.035, 12
cy.use_denoising, cy.denoiser, cy.denoising_input_passes = True, 'OPENIMAGEDENOISE', 'RGB_ALBEDO_NORMAL'
cy.max_bounces, cy.diffuse_bounces, cy.glossy_bounces, cy.transmission_bounces, cy.transparent_max_bounces = 6, 4, 3, 6, 6
cy.sample_clamp_indirect, cy.caustics_reflective, cy.caustics_refractive, cy.use_light_tree = 3, False, False, True
cy.use_auto_tile = False
vl = sc.view_layers[0]
for g in ('warm', 'neon', 'street'):
    vl.lightgroups.add(name=g)
r.image_settings.media_type = 'MULTI_LAYER_IMAGE' if hasattr(r.image_settings, 'media_type') else r.image_settings.file_format
r.image_settings.file_format, r.image_settings.color_depth, r.image_settings.exr_codec = 'OPEN_EXR_MULTILAYER', '16', 'ZIP'
r.filepath = f'{OUT}/{who}.exr'
bpy.ops.render.render(write_still=True)
print('done', who, round(time.time() - t, 1), 's', flush=True)
