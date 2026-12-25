"""Hair: who wears which (groom_<name>.py makes it), its colours, and the measure of a head that springs and hats go by."""
import importlib

import numpy as np

COLORS = dict(zara=('#efe2c2', '#c9b484'), ruby=('#141014', '#8c1222'), brick=('#b04e1c', '#8a3410'), vik=('#33242a', '#e6e0dc'), odile=('#f1f3f9', '#9aa0b4'), lucien=('#37231a', '#4a3024'))


class Head:
    """The middle of the skull and its radius, in game space."""

    def __init__(self, body):
        n = body.neutral
        ids = body.vg['body']
        q = body.v[ids[(n[ids][:, 1] > 6.9) & (np.abs(n[ids][:, 0]) < 0.9)]]
        self.top = q[:, 1].max()
        eye = body.eye_ball('l')[0]
        self.c = np.array([0, eye[1] + (self.top - eye[1]) * 0.42, (q[:, 2].min() + q[:, 2].max()) / 2])
        self.r = self.top - self.c[1]


def build(name, body, rng, grade=1.0):
    """The hair of one person; `grade` below one makes it of fewer, broader locks."""
    return importlib.import_module(f'groom_{name}').build(body, rng, grade)
