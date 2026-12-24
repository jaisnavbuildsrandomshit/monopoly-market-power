"""Test pictures. usage: look.py out.png view[,view…] w h samples [city.png]    views: seat left right seat1 seat2 seat3 pit back up"""
import math, os, sys, time
import bpy
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import scene as R
out, views, w, h, spp, *rest = sys.argv[1:]  # several views: a comma list, written to out-<view>.png
t = time.time()
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.world = bpy.data.worlds.new('w')
sc.world.use_nodes = True
sc.world.node_tree.nodes['Background'].inputs[1].default_value = 0.0
R.build(rest[0] if rest else None)
print('built', round(time.time() - t, 1), 's', len(bpy.data.objects), 'objects', flush=True)
c = bpy.data.cameras.new('c')
cam = bpy.data.objects.new('c', c)
sc.collection.objects.link(cam)
sc.camera = cam
E0 = (0, -0.908, 1.357)
VIEWS = {'seat': (E0, 0, -0.425, 60), 'left': (E0, 1.0, -0.2, 60), 'right': (E0, -1.0, -0.2, 60), 'seat2': ((0, 0.908, 1.357), math.pi, -0.3, 60), 'seat1': ((-0.908, 0, 1.357), -math.pi / 2, -0.3, 60), 'seat3': ((0.908, 0, 1.357), math.pi / 2, -0.3, 60), 'pit': ((0, 1.9, 1.6), 0, -0.12, 60), 'back': ((2.6, 1.6, 1.9), 2.6, -0.12, 70), 'up': (E0, 0, 0.25, 70)}
c.sensor_fit = 'VERTICAL'
c.clip_start = 0.02
r = sc.render
r.engine, r.resolution_x, r.resolution_y = 'CYCLES', int(w), int(h)
cy = sc.cycles
cy.device, cy.samples, cy.use_adaptive_sampling, cy.adaptive_threshold, cy.use_denoising, cy.denoiser = 'CPU', int(spp), True, 0.03, True, 'OPENIMAGEDENOISE'
cy.max_bounces, cy.diffuse_bounces, cy.glossy_bounces, cy.transmission_bounces, cy.transparent_max_bounces = 6, 3, 3, 6, 6
cy.sample_clamp_indirect, cy.caustics_reflective, cy.caustics_refractive, cy.use_light_tree = 4, False, False, True
sc.view_settings.view_transform, sc.view_settings.look = 'AgX', 'AgX - Medium High Contrast'
sc.view_settings.exposure = float(os.environ.get('EXP', 0))
r.use_persistent_data = True
for v in views.split(','):
    eye, yaw, pitch, fov = VIEWS[v]
    cam.location, cam.rotation_euler = eye, (math.pi / 2 + pitch, 0, yaw)
    c.angle = math.radians(fov)
    r.filepath = out if ',' not in views else out.replace('.png', f'-{v}.png')
    bpy.ops.render.render(write_still=True)
    print(v, round(time.time() - t, 1), 's', flush=True)
