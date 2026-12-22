"""Build the casino hall in Blender, make its lightmap UVs, bake light, export glTF.

Run:  . /opt/b3d/env/bin/activate && nice -n 10 python build.py <mode> [options]
Modes: textures | scene | preview | bake | finish | export | spots   (see main())
Work files go to --work (default: the scratchpad); game assets go to game/src/assets/casino.
"""
import argparse
import json
import math
import os
import sys
import time

import bpy
import numpy as np
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import lib  # noqa: E402
import materials  # noqa: E402
import hall  # noqa: E402
import areas  # noqa: E402
import props  # noqa: E402

ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
ASSETS = os.path.join(ROOT, 'game', 'src', 'assets', 'casino')
SCALE = 50.0  # game units per metre


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def build_scene(work):
    reset()
    texdir = os.path.join(work, 'tex')
    S = lib.Scene()
    materials.define(S)
    RS = lib.Scene()
    RS.mats = S.mats
    T = lib.Scene()
    T.mats = S.mats

    hall.shell(S)
    areas.bar(S)
    areas.slots(S)
    wheel = areas.east(S, RS)
    areas.south(S)
    props.extras(S)
    areas.table(T)

    # world-space wheel axis
    fx, fy, fa = hall.FRAMES['E']
    wm = lib.trans(fx, fy, 0) @ lib.rotz(fa)
    wheel_w = wm @ Vector(wheel)

    objs = lib.finish_meshes(S)
    robjs = lib.finish_meshes(RS)
    tobjs = lib.finish_meshes(T)

    bmats = {}
    for name, m in S.mats.items():
        bmats[name] = materials.make_blender_material(m, texdir)
    for group in (objs, robjs, tobjs):
        for name, o in group.items():
            o.data.materials.append(bmats[name])
            o.name = name
    # the rotor group: an empty at the wheel axis; its parts keep their own offsets
    rot = bpy.data.objects.new('rotor', None)
    bpy.context.scene.collection.objects.link(rot)
    rot.location = wheel_w
    for o in robjs.values():
        o.parent = rot
    tab = bpy.data.objects.new('table', None)
    bpy.context.scene.collection.objects.link(tab)
    for o in tobjs.values():
        o.parent = tab

    # lights
    for (kind, name, loc, rot_, energy, color, size, extra) in S.lights:
        ld = bpy.data.lights.new(name, kind)
        ld.energy = energy
        ld.color = color
        if kind == 'AREA':
            ld.shape = 'DISK'
            ld.size = size
        elif kind == 'POINT':
            ld.shadow_soft_size = size
        lo = bpy.data.objects.new(name, ld)
        lo.location = loc
        if rot_ is not None:
            lo.rotation_euler = rot_
        lo.data['channel'] = 'A'
        bpy.context.scene.collection.objects.link(lo)

    # spots (people the controller adds later), in game units
    spots = []
    for (name, kind, loc, facing, extra) in S.empties:
        e = bpy.data.objects.new(name, None)
        e.empty_display_type = 'ARROWS'
        e.location = loc
        e.rotation_euler = (0, 0, math.atan2(facing.y, facing.x) - math.pi / 2)
        e['kind'] = kind
        bpy.context.scene.collection.objects.link(e)
    return S, objs, wheel_w


def eye_points():
    """Where a player's eye can be: round each seat, a cloud of small head movements, leaning in, and higher up."""
    pts = []
    for (loc, yaw) in SEATS.values():
        fx, fy = -math.sin(yaw), math.cos(yaw)  # facing direction in the plan
        rx, ry = fy, -fx  # to the right
        for side in (-0.22, 0.0, 0.22):
            for fwd in (-0.12, 0.1, 0.32):
                for h in (0.42, 0.58, 0.78):
                    pts.append((loc[0] + rx * side + fx * fwd, loc[1] + ry * side + fy * fwd, h))
        for side in (-0.4, 0.0, 0.4):
            for (fwd, h) in ((-0.5, 1.1), (-0.3, 1.6), (0.2, 1.3)):
                pts.append((loc[0] + rx * side + fx * fwd, loc[1] + ry * side + fy * fwd, h))
    return np.array(pts, np.float32)


def visible_triangles(lm_objs, skip_names):
    """Which triangles of the lightmapped objects can any player's eye see? Rays against the whole hall."""
    from mathutils.bvhtree import BVHTree
    verts, polys = [], []
    base = 0
    for o in bpy.data.objects:
        if o.type != 'MESH' or o.name in skip_names:
            continue
        me = o.data
        M = np.array(o.matrix_world)
        n = len(me.vertices)
        co = np.empty(n * 3, np.float32)
        me.vertices.foreach_get('co', co)
        co = co.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]
        idx = np.empty(len(me.loops), np.int64)
        me.loops.foreach_get('vertex_index', idx)
        verts.extend(map(tuple, co))
        polys.extend(map(tuple, (idx.reshape(-1, 3) + base)))
        base += n
    bvh = BVHTree.FromPolygons(verts, polys)
    eyes = eye_points()
    rng = np.random.RandomState(1)
    out = {}
    t0 = time.time()
    total = vis_total = 0
    for o in lm_objs:
        me = o.data
        M = np.array(o.matrix_world)
        n = len(me.vertices)
        co = np.empty(n * 3, np.float32)
        me.vertices.foreach_get('co', co)
        co = co.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]
        tri = np.empty(len(me.loops), np.int64)
        me.loops.foreach_get('vertex_index', tri)
        tri = tri.reshape(-1, 3)
        a, b, c = co[tri[:, 0]], co[tri[:, 1]], co[tri[:, 2]]
        nrm = np.cross(b - a, c - a)
        nrm /= np.maximum(np.linalg.norm(nrm, axis=1, keepdims=True), 1e-12)
        samples = [(a + b + c) / 3, a * 0.6 + b * 0.2 + c * 0.2, a * 0.2 + b * 0.6 + c * 0.2, a * 0.2 + b * 0.2 + c * 0.6]
        vis = np.zeros(len(tri), bool)
        order = rng.permutation(len(eyes))
        for sp in samples:
            todo = np.nonzero(~vis)[0]
            if not len(todo):
                break
            P = sp[todo] + nrm[todo] * 0.004
            facing = np.einsum('ij,ikj->ik', nrm[todo], eyes[None, :, :] - P[:, None, :]) > 0  # (T, E)
            for k, ti in enumerate(todo):
                p = P[k]
                fe = np.nonzero(facing[k])[0]
                if not len(fe):
                    continue
                for e in order[np.isin(order, fe)] if len(fe) < len(order) else order:
                    d = eyes[e] - p
                    dist = float(np.linalg.norm(d))
                    if bvh.ray_cast(Vector(p), Vector(d / dist), dist - 0.01)[0] is None:
                        vis[ti] = True
                        break
        out[o.name] = vis
        total += len(vis)
        vis_total += int(vis.sum())
    print('visible triangles', vis_total, 'of', total, round(time.time() - t0), 's')
    return out


def make_lightmap_uv(objs, S, res=2048, texel_cm=2.0, fast=False):
    """Second UV set for every lightmapped object. Triangles no eye can see take no atlas space (they borrow the
    light of the nearest visible triangle); the rest are packed together by xatlas, at the finest density that fits."""
    import xatlas
    from scipy.spatial import cKDTree
    lm = [o for n, o in objs.items() if S.mats[n].lm]
    skip = {n for n in S.mats if n in ('glass', 'crystal')}
    vis = {o.name: np.ones(len(o.data.polygons), bool) for o in lm} if fast else visible_triangles(lm, skip)
    data = []
    for o in lm:
        me = o.data
        n = len(me.vertices)
        pos = np.empty(n * 3, np.float32)
        me.vertices.foreach_get('co', pos)
        pos = pos.reshape(-1, 3)
        idx = np.empty(len(me.loops), np.uint32)
        me.loops.foreach_get('vertex_index', idx)
        tri = idx.reshape(-1, 3)
        data.append((o, pos, tri, vis[o.name]))
    co = xatlas.ChartOptions()
    co.max_iterations = 1
    co.max_cost = 8.0
    tpu = 100.0 / texel_cm
    t0 = time.time()
    while True:
        atlas = xatlas.Atlas()
        for (o, pos, tri, v) in data:
            atlas.add_mesh(pos, np.ascontiguousarray(tri[v]))
        po = xatlas.PackOptions()
        po.resolution = res
        po.padding = 2
        po.bilinear = True
        po.texels_per_unit = tpu
        po.rotate_charts = True
        atlas.generate(co, po)
        if atlas.atlas_count == 1 or tpu < 10:
            break
        tpu *= 0.94
    print('xatlas', round(time.time() - t0, 1), 's, texel', round(100 / tpu, 2), 'cm, charts', atlas.chart_count, 'util', round(atlas.utilization, 2), 'atlases', atlas.atlas_count)
    # invisible triangles borrow the UV of the nearest visible one (zero area, so they bake nothing)
    cents, uvs_vis = [], []
    new_uv = []
    for i, (o, pos, tri, v) in enumerate(data):
        vm, ind, uvs = atlas.get_mesh(i)
        ind = ind.reshape(-1, 3)
        cu = uvs[ind]  # (Tv, 3, 2)
        full = np.zeros((len(tri), 3, 2), np.float32)
        full[v] = cu
        new_uv.append(full)
        ctr = pos[tri].mean(axis=1)
        cents.append(ctr[v])
        uvs_vis.append(cu.mean(axis=1))
    allc = np.concatenate(cents)
    alluv = np.concatenate(uvs_vis)
    tree = cKDTree(allc)
    for i, (o, pos, tri, v) in enumerate(data):
        if (~v).any():
            ctr = pos[tri[~v]].mean(axis=1)
            _, nn = tree.query(ctr)
            new_uv[i][~v] = alluv[nn][:, None, :]
        me = o.data
        att = me.attributes.new('vis', 'BOOLEAN', 'FACE')
        att.data.foreach_set('value', v.astype(bool))
        layer = me.uv_layers.new(name='Lightmap')
        layer.data.foreach_set('uv', new_uv[i].reshape(-1).astype(np.float32))
        me.uv_layers.active = layer
    return atlas.width, atlas.height


def prep_bake_nodes(objs, S, image):
    """Give every lightmapped material an image node (selected, active) to bake into."""
    for name, o in objs.items():
        if not S.mats[name].lm:
            continue
        mat = o.data.materials[0]
        nt = mat.node_tree
        n = nt.nodes.new('ShaderNodeTexImage')
        n.name = 'BAKE'
        n.image = image
        nt.nodes.active = n
        n.select = True


def set_pass(S, which):
    """Switch emitters and lights for bake pass A (warm), B (neon and screens) or 'all' (previews)."""
    for name, m in S.mats.items():
        if m.emit is None:
            continue
        mat = bpy.data.materials[name]
        b = mat.node_tree.nodes['Principled BSDF']
        on = which == 'all' or m.channel == which
        b.inputs['Emission Strength'].default_value = m.emit_strength if on else 0.0
    for o in bpy.data.objects:
        if o.type == 'LIGHT':
            o.hide_render = not (which in ('A', 'all'))


def cycles_setup(samples, res=None):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    cy = sc.cycles
    cy.device = 'CPU'
    cy.samples = samples
    cy.use_denoising = False
    cy.max_bounces = 6
    cy.diffuse_bounces = 5
    cy.glossy_bounces = 3
    cy.transmission_bounces = 2
    cy.transparent_max_bounces = 4
    cy.sample_clamp_indirect = 8.0
    cy.sample_clamp_direct = 0.0
    cy.caustics_reflective = False
    cy.caustics_refractive = False
    cy.use_adaptive_sampling = True
    cy.adaptive_threshold = 0.02
    bpy.context.scene.world = bpy.data.worlds.new('w')
    bpy.context.scene.world.use_nodes = True
    bpy.context.scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.0
    sc.render.threads_mode = 'AUTO'
    sc.view_settings.view_transform = 'Standard'


def denoise_image(arr):
    """Denoise a float RGB array with Blender's compositor (OpenImageDenoise)."""
    h, w = arr.shape[:2]
    sc = bpy.context.scene
    img = bpy.data.images.new('dn_in', w, h, float_buffer=True, alpha=True)
    rgba = np.ones((h, w, 4), np.float32)
    rgba[..., :3] = arr[..., :3]
    img.pixels.foreach_set(rgba.ravel())
    tree = bpy.data.node_groups.new('dn', 'CompositorNodeTree')
    tree.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
    sc.compositing_node_group = tree
    im = tree.nodes.new('CompositorNodeImage')
    im.image = img
    dn = tree.nodes.new('CompositorNodeDenoise')
    dn.inputs['HDR'].default_value = True
    out = tree.nodes.new('NodeGroupOutput')
    tree.links.new(im.outputs['Image'], dn.inputs['Image'])
    tree.links.new(dn.outputs['Image'], out.inputs['Image'])
    sc.render.resolution_x = w
    sc.render.resolution_y = h
    sc.render.resolution_percentage = 100
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = 1
    sc.render.compositor_device = 'CPU'
    sc.render.use_compositing = True
    sc.render.image_settings.file_format = 'OPEN_EXR'
    sc.render.image_settings.color_depth = '32'
    path = os.path.join(os.environ.get('WORK', '/tmp'), 'dn_out.exr')
    sc.render.filepath = path
    sc.view_settings.view_transform = 'Raw'
    bpy.ops.render.render(write_still=True)
    res = bpy.data.images.load(path)
    px = np.empty(w * h * 4, np.float32)
    res.pixels.foreach_get(px)
    return px.reshape(h, w, 4)[..., :3].copy()


# ---------------------------------------------------------------------------
# Previews from the players' eyes.
# ---------------------------------------------------------------------------

SEATS = {
    'S': ((0, -0.82, 0.55), 0.0),  # south player, looks north (+y)
    'N': ((0, 0.82, 0.55), math.pi),
    'W': ((-0.82, 0, 0.55), -math.pi / 2),
    'E': ((0.82, 0, 0.55), math.pi / 2),
}


def render_view(path, loc, yaw, pitch, w=960, h=540, samples=24, fov=62, denoise=True):
    sc = bpy.context.scene
    cam = bpy.data.objects.get('cam')
    if cam is None:
        cd = bpy.data.cameras.new('cam')
        cam = bpy.data.objects.new('cam', cd)
        sc.collection.objects.link(cam)
    cam.data.angle_x = math.radians(fov)
    cam.data.clip_start = 0.05
    cam.location = loc
    # camera looks down -z with +y up; yaw 0 = facing +y (north)
    cam.rotation_euler = (math.pi / 2 + math.radians(pitch), 0, yaw)
    sc.camera = cam
    sc.render.resolution_x = w
    sc.render.resolution_y = h
    sc.render.resolution_percentage = 100
    sc.cycles.samples = samples
    sc.cycles.use_denoising = denoise
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGB'
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'None'
    sc.view_settings.exposure = float(os.environ.get('EXPO', '0'))
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)


def face_check():
    """Paint back faces red so wrongly wound faces show in a preview."""
    for mat in bpy.data.materials:
        if not mat.use_nodes:
            continue
        nt = mat.node_tree
        out = [n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'][0]
        geo = nt.nodes.new('ShaderNodeNewGeometry')
        em = nt.nodes.new('ShaderNodeEmission')
        em.inputs['Color'].default_value = (1, 0, 0, 1)
        em.inputs['Strength'].default_value = 1
        mix = nt.nodes.new('ShaderNodeMixShader')
        em2 = nt.nodes.new('ShaderNodeEmission')
        em2.inputs['Color'].default_value = (0.35, 0.35, 0.35, 1)
        nt.links.new(geo.outputs['Backfacing'], mix.inputs['Fac'])
        nt.links.new(em2.outputs['Emission'], mix.inputs[1])
        nt.links.new(em.outputs['Emission'], mix.inputs[2])
        nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('mode')
    ap.add_argument('--work', default='/tmp/claude-0/s/274445629593/scratchpad/casino')
    ap.add_argument('--res', type=int, default=2048)
    ap.add_argument('--samples', type=int, default=32)
    ap.add_argument('--pass_', default='A')
    ap.add_argument('--views', default='SN')
    ap.add_argument('--pitch', type=float, default=0.0)
    ap.add_argument('--yaw', type=float, default=0.0, help='degrees added to the seat facing')
    ap.add_argument('--w', type=int, default=960)
    ap.add_argument('--h', type=int, default=540)
    ap.add_argument('--tag', default='p')
    ap.add_argument('--cam', default='')
    ap.add_argument('--look', default='')
    ap.add_argument('--fov', type=float, default=62)
    ap.add_argument('--facecheck', action='store_true')
    ap.add_argument('--fast', action='store_true', help='scene: skip the visibility test (previews only)')
    ap.add_argument('--texel', type=float, default=1.5)
    a = ap.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:])
    os.makedirs(a.work, exist_ok=True)
    os.environ['WORK'] = a.work
    blend = os.path.join(a.work, 'casino.blend')

    if a.mode == 'textures':
        import textures
        textures.make_all(os.path.join(a.work, 'tex'))
        return

    S = lib.Scene()
    materials.define(S)

    if a.mode == 'scene':
        t0 = time.time()
        S, objs, wheel = build_scene(a.work)
        print('built', round(time.time() - t0, 1), 's; triangles per material:')
        tot = 0
        for n, o in sorted(objs.items()):
            print(f'  {n}: {len(o.data.polygons)}')
            tot += len(o.data.polygons)
        print('total static tris', tot)
        W, H = make_lightmap_uv(objs, S, a.res, a.texel, a.fast)
        bpy.ops.wm.save_as_mainfile(filepath=blend)
        return

    bpy.ops.wm.open_mainfile(filepath=blend)

    if a.mode == 'preview':
        cycles_setup(a.samples)
        if a.facecheck:
            face_check()
        set_pass(S, 'all')
        if a.cam:
            c = Vector([float(x) for x in a.cam.split(',')])
            lk = Vector([float(x) for x in a.look.split(',')])
            cam_d = bpy.data.cameras.new('cam')
            cam_o = bpy.data.objects.new('cam', cam_d)
            bpy.context.scene.collection.objects.link(cam_o)
            cam_o.location = c
            cam_o.rotation_euler = (lk - c).to_track_quat('-Z', 'Y').to_euler()
            cam_d.angle_x = math.radians(a.fov)
            cam_d.clip_start = 0.05
            sc = bpy.context.scene
            sc.camera = cam_o
            sc.render.resolution_x = a.w
            sc.render.resolution_y = a.h
            sc.cycles.samples = a.samples
            sc.cycles.use_denoising = True
            sc.view_settings.view_transform = 'AgX'
            sc.render.image_settings.file_format = 'PNG'
            sc.render.filepath = os.path.join(a.work, f'{a.tag}_cam.png')
            bpy.ops.render.render(write_still=True)
            return
        for v in a.views:
            loc, yaw = SEATS[v]
            render_view(os.path.join(a.work, f'{a.tag}_{v}_{int(a.yaw):+d}_{int(a.pitch):+d}.png'), loc, yaw - math.radians(a.yaw), a.pitch, a.w, a.h, a.samples)
        return

    if a.mode == 'bake':
        cycles_setup(a.samples)
        sc = bpy.context.scene
        sc.cycles.use_adaptive_sampling = False
        objs = {o.name: o for o in bpy.data.objects if o.type == 'MESH' and o.name in S.mats}
        lmobjs = [o for n, o in objs.items() if S.mats[n].lm]
        img = bpy.data.images.new('lm' + a.pass_, a.res, a.res, float_buffer=True, alpha=False)
        prep_bake_nodes(objs, S, img)
        set_pass(S, a.pass_)
        for o in bpy.data.objects:
            o.select_set(False)
        for o in lmobjs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = lmobjs[0]
        t0 = time.time()
        bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=4, margin_type='EXTEND', use_clear=True, target='IMAGE_TEXTURES', uv_layer='Lightmap')
        print('baked', a.pass_, round(time.time() - t0), 's')
        px = np.empty(a.res * a.res * 4, np.float32)
        img.pixels.foreach_get(px)
        np.save(os.path.join(a.work, f'raw_{a.pass_}.npy'), px.reshape(a.res, a.res, 4)[..., :3])
        return

    if a.mode == 'finish':
        # denoise, scale to 8 bits, write the lightmaps
        from PIL import Image
        info = {}
        for p in ('A', 'B'):
            f = os.path.join(a.work, f'raw_{p}.npy')
            if not os.path.exists(f):
                continue
            arr = np.load(f)
            arr = np.maximum(arr, 0)
            try:
                dn = denoise_image(arr)
                print('denoised', p)
            except Exception as e:  # fall back to the raw bake
                print('denoise failed', e)
                dn = arr
            dn = np.maximum(dn, 0)
            lum = dn.mean(axis=2)
            nz = lum[lum > 1e-5]
            scale = float(np.percentile(nz, 99.7)) if len(nz) else 1.0
            scale = max(scale, 1e-4)
            enc = np.clip(dn / scale, 0, 1)
            enc = np.where(enc <= 0.0031308, enc * 12.92, 1.055 * np.power(enc, 1 / 2.4) - 0.055)
            im = Image.fromarray((enc * 255 + 0.5).astype(np.uint8)[::-1])  # Blender rows run bottom-up
            os.makedirs(ASSETS, exist_ok=True)
            im.save(os.path.join(ASSETS, f'lightmap_{p}.webp'), quality=92, method=6)
            im.save(os.path.join(a.work, f'lightmap_{p}.png'))
            info[p] = {'scale': scale, 'size': a.res}
            print(p, 'scale', scale)
        old = {}
        jf = os.path.join(ASSETS, 'lightmaps.json')
        if os.path.exists(jf):
            old = json.load(open(jf))
        old.update(info)
        json.dump(old, open(jf, 'w'), indent=1)
        return

    if a.mode == 'export':
        export(S, a.work)
        return


def export(S, work):
    """Write hall.glb (everything but the table) and table.glb; spots.json."""
    objs = [o for o in bpy.data.objects if o.type == 'MESH']
    table_names = {o.name for o in bpy.data.objects if o.parent and o.parent.name == 'table'}
    # triangles no eye can see are left out of the files (they have no lightmap space either)
    import bmesh
    dropped = 0
    for o in objs:
        att = o.data.attributes.get('vis')
        if att is None or o.name in table_names:
            continue
        bm = bmesh.new()
        bm.from_mesh(o.data)
        lay = bm.faces.layers.bool.get('vis')
        dead = [f for f in bm.faces if not f[lay]]
        dropped += len(dead)
        bmesh.ops.delete(bm, geom=dead, context='FACES')
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
        bm.to_mesh(o.data)
        bm.free()
    print('left out', dropped, 'hidden triangles')
    # remove bake nodes
    for mat in bpy.data.materials:
        if mat.node_tree and 'BAKE' in mat.node_tree.nodes:
            mat.node_tree.nodes.remove(mat.node_tree.nodes['BAKE'])
    os.makedirs(ASSETS, exist_ok=True)

    def sel(names_filter):
        for o in bpy.data.objects:
            o.select_set(False)
        for o in bpy.data.objects:
            if names_filter(o):
                o.select_set(True)

    kw = dict(export_format='GLB', use_selection=True, export_apply=False, export_yup=True, export_cameras=False, export_lights=False,
              export_image_format='WEBP', export_texcoords=True, export_normals=True, export_tangents=False, export_materials='EXPORT',
              export_extras=False, export_animations=False, export_skins=False)
    sel(lambda o: (o.type == 'MESH' and o.name not in table_names) or (o.type == 'EMPTY' and o.name == 'rotor'))
    bpy.ops.export_scene.gltf(filepath=os.path.join(work, 'hall_raw.glb'), **kw)
    sel(lambda o: o.name in table_names or o.name == 'table')
    bpy.ops.export_scene.gltf(filepath=os.path.join(work, 'table_raw.glb'), **kw)
    # spots, in game units (x east, z = -y)
    spots = []
    for o in bpy.data.objects:
        if o.type == 'EMPTY' and 'kind' in o:
            p = o.location
            yaw = o.rotation_euler.z + math.pi / 2  # facing direction angle in the Blender xy plane
            fx, fy = math.cos(yaw), math.sin(yaw)
            spots.append({'name': o.name, 'kind': o['kind'], 'pos': [round(p.x * SCALE, 1), round(p.z * SCALE, 1), round(-p.y * SCALE, 1)],
                          'ry': round(math.atan2(fx, -fy), 3)})
    json.dump(spots, open(os.path.join(ASSETS, 'spots.json'), 'w'), indent=1)
    print('spots', len(spots))


if __name__ == '__main__':
    main()
