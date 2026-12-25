"""Blender side: objects from parts, preview materials, face shapes, skeleton, export."""
import os

import bpy
import numpy as np

import blend as B


def gb(p):
    """Game space (y up, facing −z) to Blender (z up)."""
    p = np.asarray(p, float)
    return np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1)
