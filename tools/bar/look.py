"""Test pictures. usage: look.py out.png view w h samples [street.png]    views: seat seat1 seat2 seat3 left right top room"""
import math, os, sys, time
import bpy
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import scene as R
from mathutils import Vector
out, views, w, h, spp, *rest = sys.argv[1:]  # several views: a comma list, written to out-<view>.png
t = time.time()
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True
sc.world.node_tree.nodes['Background'].inputs[1].default_value = 0.0
R.build(rest[0] if rest else None)
print('built', round(time.time() - t, 1), 's', len(bpy.data.objects), 'objects', flush=True)
c = bpy.data.cameras.new('c'); cam = bpy.data.objects.new('c', c); sc.collection.objects.link(cam); sc.camera = cam
VIEWS = {'seat': ((0, -0.908, 1.357), 0, -0.425, 60), 'left': ((0, -0.908, 1.357), 1.0, -0.2, 60), 'right': ((0, -0.908, 1.357), -1.0, -0.2, 60), 'seat2': ((0, 0.908, 1.357), math.pi, -0.3, 60), 'seat1': ((-0.908, 0, 1.357), -math.pi / 2, -0.3, 60), 'seat3': ((0.908, 0, 1.357), math.pi / 2, -0.3, 60), 'room': ((2.6, -2.9, 1.9), 0.75, -0.12, 70)}
c.sensor_fit = 'VERTICAL'; c.clip_start = 0.02
r = sc.render; r.engine = 'CYCLES'; r.resolution_x, r.resolution_y = int(w), int(h); r.filepath = out
cy = sc.cycles; cy.device = 'CPU'; cy.samples = int(spp); cy.use_adaptive_sampling = True; cy.adaptive_threshold = 0.03; cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'
cy.max_bounces, cy.diffuse_bounces, cy.glossy_bounces, cy.transmission_bounces, cy.transparent_max_bounces = 7, 4, 4, 7, 8
cy.sample_clamp_indirect = 4; cy.caustics_reflective = cy.caustics_refractive = False; cy.use_light_tree = True
r.threads_mode = 'AUTO'
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = float(os.environ.get('EXP', 0))
for v in views.split(','):
    eye, yaw, pitch, fov = VIEWS[v]
    cam.location = eye; cam.rotation_euler = (math.pi / 2 + pitch, 0, yaw); c.angle = math.radians(fov)
    r.filepath = out if ',' not in views else out.replace('.png', f'-{v}.png')
    bpy.ops.render.render(write_still=True)
print('done', round(time.time() - t, 1), 's', flush=True)
