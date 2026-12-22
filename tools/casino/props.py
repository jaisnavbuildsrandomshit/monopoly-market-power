"""Chandeliers, planters and the small things that make the room feel used."""
from hall import chandelier, pot

CHANDELIERS = [(-1.92, 1.92), (1.92, 1.92), (0.0, -1.92)]
PALMS = [(-3.9, 3.9), (3.9, 3.9), (-3.9, -3.9), (3.9, -3.9), (-3.55, 3.2), (3.55, 3.2)]


def extras(S):
    for (x, y) in CHANDELIERS:
        chandelier(S, x, y)
    for (x, y) in PALMS:
        pot(S, x, y)
