"""
Generates a realistic, richly detailed 4-story Modern PG Residence 3D architectural model
in Blender 5.3+ with embedded procedural PBR image textures, illuminated furnished interiors,
balcony furniture & downlights, rooftop lounge pergola, and lush organic landscaping.
Exports both .blend source and WebGL-ready .glb.
"""

import math
import os
import random
import bpy
from mathutils import Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.abspath(os.path.join(SCRIPT_DIR, ".."))
OUT_GLB = os.path.join(ROOT_DIR, "client", "public", "models", "pg-hero-building.glb")
OUT_BLEND = os.path.join(ROOT_DIR, "scripts", "blender", "pg_hero_building.blend")


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def set_bsdf(bsdf, **kwargs):
    for key, val in kwargs.items():
        if key in bsdf.inputs:
            bsdf.inputs[key].default_value = val


def generate_image_texture(name, width, height, pixel_fn):
    img = bpy.data.images.new(name=name, width=width, height=height, alpha=False)
    pixels = [0.0] * (width * height * 4)
    for y in range(height):
        v = y / max(1, height - 1)
        for x in range(width):
            u = x / max(1, width - 1)
            r, g, b = pixel_fn(u, v, x, y)
            idx = (y * width + x) * 4
            pixels[idx] = max(0.0, min(1.0, r))
            pixels[idx + 1] = max(0.0, min(1.0, g))
            pixels[idx + 2] = max(0.0, min(1.0, b))
            pixels[idx + 3] = 1.0
    img.pixels.foreach_set(pixels)
    img.pack()
    return img


def make_textured_pbr_material(name, image, roughness=0.72, metallic=0.0, uv_scale=(1.0, 1.0)):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nodes = nt.nodes
    links = nt.links
    bsdf = nodes.get("Principled BSDF")

    tex_coord = nodes.new("ShaderNodeTexCoord")
    mapping = nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (uv_scale[0], uv_scale[1], 1.0)

    tex_node = nodes.new("ShaderNodeTexImage")
    tex_node.image = image

    links.new(tex_coord.outputs["Generated"], mapping.inputs["Vector"])
    links.new(mapping.outputs["Vector"], tex_node.inputs["Vector"])
    links.new(tex_node.outputs["Color"], bsdf.inputs["Base Color"])
    set_bsdf(bsdf, Roughness=roughness, Metallic=metallic)
    return mat


def make_pbr_material(
    name,
    base_color=(0.8, 0.8, 0.8, 1.0),
    roughness=0.5,
    metallic=0.0,
    emission_color=None,
    emission_strength=0.0,
    alpha=1.0,
    ior=1.45,
):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    set_bsdf(
        bsdf,
        **{
            "Base Color": base_color,
            "Roughness": roughness,
            "Metallic": metallic,
            "IOR": ior,
            "Alpha": alpha,
        },
    )
    if emission_color is not None and emission_strength > 0:
        set_bsdf(
            bsdf,
            **{
                "Emission Color": emission_color,
                "Emission Strength": emission_strength,
            },
        )
    if alpha < 1.0 and hasattr(mat, "blend_method"):
        mat.blend_method = "BLEND"
    return mat


def create_architectural_textures():
    rng = random.Random(42)

    # 1. Warm Cream Architectural Panel Stucco (subtle tile seams + micro grain)
    stucco_img = generate_image_texture(
        "Tex_Stucco_Panels",
        256,
        256,
        lambda u, v, x, y: (
            (0.84, 0.83, 0.80)
            if (x % 64 < 2 or y % 64 < 2)
            else (
                0.95 - (math.sin(u * 30 + v * 12) * 0.01 + rng.uniform(-0.015, 0.015)),
                0.93 - (math.sin(u * 30 + v * 12) * 0.01 + rng.uniform(-0.015, 0.015)),
                0.89 - (math.sin(u * 30 + v * 12) * 0.01 + rng.uniform(-0.015, 0.015)),
            )
        ),
    )

    # 2. Warm Sandstone / Travertine Cladding Blocks
    stone_img = generate_image_texture(
        "Tex_Travertine_Stone",
        256,
        256,
        lambda u, v, x, y: (
            (0.60, 0.54, 0.47)
            if (y % 32 < 2 or (x + (y // 32) * 48) % 96 < 2)
            else (
                0.78 + math.sin(v * 40 + u * 8) * 0.03 + rng.uniform(-0.02, 0.02),
                0.71 + math.sin(v * 40 + u * 8) * 0.025 + rng.uniform(-0.02, 0.02),
                0.62 + math.sin(v * 40 + u * 8) * 0.02 + rng.uniform(-0.02, 0.02),
            )
        ),
    )

    # 3. Rich Natural Teak / Oak Wood Grain (planked slats)
    wood_img = generate_image_texture(
        "Tex_Warm_Teak",
        256,
        256,
        lambda u, v, x, y: (
            (0.32, 0.18, 0.09)
            if (x % 32 < 2)
            else (
                0.58 + math.sin(v * 45 + math.sin(u * 12) * 3.0) * 0.05 + ((x // 32) % 3) * 0.025,
                0.35 + math.sin(v * 45 + math.sin(u * 12) * 3.0) * 0.035 + ((x // 32) % 3) * 0.015,
                0.18 + math.sin(v * 45 + math.sin(u * 12) * 3.0) * 0.02 + ((x // 32) % 3) * 0.008,
            )
        ),
    )

    # 4. Architectural Courtyard Flagstone Pavers
    paver_img = generate_image_texture(
        "Tex_Pavers",
        256,
        256,
        lambda u, v, x, y: (
            (0.46, 0.50, 0.57)
            if (x % 42 < 2 or y % 42 < 2)
            else (
                0.77 + ((x // 42 + y // 42) % 3) * 0.025 + rng.uniform(-0.015, 0.015),
                0.80 + ((x // 42 + y // 42) % 3) * 0.025 + rng.uniform(-0.015, 0.015),
                0.85 + ((x // 42 + y // 42) % 3) * 0.02 + rng.uniform(-0.015, 0.015),
            )
        ),
    )

    # 5. Mowed Lawn Turf Stripes
    lawn_img = generate_image_texture(
        "Tex_Lawn_Turf",
        256,
        256,
        lambda u, v, x, y: (
            0.17 + (0.04 if (x // 32) % 2 == 0 else 0.0) + rng.uniform(-0.02, 0.02),
            0.44 + (0.06 if (x // 32) % 2 == 0 else 0.0) + rng.uniform(-0.025, 0.025),
            0.16 + (0.02 if (x // 32) % 2 == 0 else 0.0) + rng.uniform(-0.015, 0.015),
        ),
    )

    return {
        "stucco": stucco_img,
        "stone": stone_img,
        "wood": wood_img,
        "paver": paver_img,
        "lawn": lawn_img,
    }


def ensure_collection(name):
    col = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(col)
    return col


def link_to_collection(obj, col):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)


def add_box(name, size, location, material, col, bevel=0.0, rotation=(0.0, 0.0, 0.0)):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=location, rotation=rotation)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = (size[0], size[1], size[2])
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if material is not None:
        obj.data.materials.append(material)
    if bevel > 0:
        mod = obj.modifiers.new(name="Bevel", type="BEVEL")
        mod.width = bevel
        mod.segments = 2
        bpy.ops.object.modifier_apply(modifier=mod.name)
    link_to_collection(obj, col)
    return obj


def add_cylinder(name, radius, depth, location, material, col, vertices=16, rotation=(0.0, 0.0, 0.0), smooth=True):
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=vertices,
        radius=radius,
        depth=depth,
        location=location,
        rotation=rotation,
    )
    obj = bpy.context.active_object
    obj.name = name
    if smooth:
        for p in obj.data.polygons:
            p.use_smooth = True
    if material is not None:
        obj.data.materials.append(material)
    link_to_collection(obj, col)
    return obj


def add_detailed_tree(name, base_pos, scale, mats, col, seed=1):
    """Creates a multi-branch realistic architectural tree with organic leaf crown."""
    rng = random.Random(seed)
    bx, by, bz = base_pos

    # Main Tapered Trunk
    trunk_h = 1.65 * scale
    bpy.ops.mesh.primitive_cone_add(
        vertices=12,
        radius1=0.17 * scale,
        radius2=0.09 * scale,
        depth=trunk_h,
        location=(bx, by, bz + trunk_h / 2),
    )
    trunk = bpy.context.active_object
    trunk.name = f"{name}_Trunk"
    for p in trunk.data.polygons:
        p.use_smooth = True
    trunk.data.materials.append(mats["bark"])
    link_to_collection(trunk, col)

    # 3 Organic Angled Limbs
    limb_specs = [
        (0.0, 0.42, 0.22, 0.35),
        (2.1, 0.45, -0.25, 0.3),
        (4.2, 0.38, 0.15, -0.35),
    ]
    for idx, (az, tilt, rx, ry) in enumerate(limb_specs):
        lx = bx + math.cos(az) * 0.25 * scale
        ly = by + math.sin(az) * 0.25 * scale
        lz = bz + trunk_h * 0.88
        add_cylinder(
            f"{name}_Limb_{idx}",
            radius=0.055 * scale,
            depth=0.95 * scale,
            location=(lx, ly, lz + 0.25 * scale),
            material=mats["bark"],
            col=col,
            vertices=8,
            rotation=(rx, ry, az),
        )

    # Rich layered multi-puffs canopy (14 sub-clusters with jittered normals)
    puffs = [
        (0.0, 0.0, 0.9, 0.72),
        (0.0, 0.0, 1.48, 0.56),
        (-0.55, 0.28, 0.52, 0.54),
        (0.58, -0.25, 0.56, 0.56),
        (0.22, 0.55, 0.62, 0.52),
        (-0.28, -0.52, 0.60, 0.50),
        (-0.62, -0.20, 0.92, 0.46),
        (0.60, 0.26, 0.95, 0.48),
        (0.15, -0.56, 1.02, 0.44),
        (-0.18, 0.52, 1.05, 0.44),
        (0.38, 0.35, 1.25, 0.42),
        (-0.36, -0.32, 1.28, 0.40),
    ]
    for i, (ox, oy, oz, rad) in enumerate(puffs):
        bpy.ops.mesh.primitive_ico_sphere_add(
            subdivisions=2,
            radius=rad * scale,
            location=(bx + ox * scale, by + oy * scale, bz + trunk_h + oz * scale),
        )
        leaf = bpy.context.active_object
        leaf.name = f"{name}_Crown_{i}"
        for v in leaf.data.vertices:
            n = v.co.normalized()
            jitter = rng.uniform(0.84, 1.16)
            v.co = v.co * jitter + n * 0.02
        for p in leaf.data.polygons:
            p.use_smooth = True
        leaf.data.materials.append(mats["foliage_a"] if i % 2 == 0 else mats["foliage_b"])
        link_to_collection(leaf, col)


def add_potted_plant(name, pos, mats, col, scale=1.0):
    px, py, pz = pos
    add_cylinder(
        f"{name}_Pot",
        radius=0.18 * scale,
        depth=0.28 * scale,
        location=(px, py, pz + 0.14 * scale),
        material=mats["pot_ceramic"],
        col=col,
        vertices=12,
    )
    for k in range(5):
        ang = (k / 5.0) * math.pi * 2
        bpy.ops.mesh.primitive_ico_sphere_add(
            subdivisions=2,
            radius=0.14 * scale,
            location=(px + math.cos(ang) * 0.11 * scale, py + math.sin(ang) * 0.11 * scale, pz + 0.34 * scale),
        )
        shrub = bpy.context.active_object
        shrub.name = f"{name}_Leaf_{k}"
        for p in shrub.data.polygons:
            p.use_smooth = True
        shrub.data.materials.append(mats["foliage_a"] if k % 2 == 0 else mats["foliage_b"])
        link_to_collection(shrub, col)


def build_pg_residence():
    clear_scene()
    col_site = ensure_collection("Site_Courtyard")
    col_arch = ensure_collection("PG_Residence_Architecture")
    col_interiors = ensure_collection("PG_Warm_Interiors")
    col_foliage = ensure_collection("PG_Landscaping")

    textures = create_architectural_textures()

    mats = {
        "plinth": make_pbr_material("Arch_Plinth_Slate", (0.14, 0.20, 0.30, 1.0), roughness=0.82),
        "paving": make_textured_pbr_material("Courtyard_Pavers", textures["paver"], roughness=0.68, uv_scale=(3.0, 2.0)),
        "lawn": make_textured_pbr_material("Courtyard_Lawn", textures["lawn"], roughness=0.90, uv_scale=(2.0, 2.0)),
        "concrete_cream": make_textured_pbr_material("Facade_Stucco", textures["stucco"], roughness=0.72, uv_scale=(2.0, 2.5)),
        "stone_warm": make_textured_pbr_material("Stone_Pier", textures["stone"], roughness=0.68, uv_scale=(1.2, 3.0)),
        "timber_soffit": make_textured_pbr_material("Warm_Teak_Soffit", textures["wood"], roughness=0.44, uv_scale=(2.0, 1.0)),
        "concrete_slate": make_pbr_material("Navy_Fascia", (0.06, 0.13, 0.24, 1.0), roughness=0.45, metallic=0.15),
        "steel_dark": make_pbr_material("Brushed_Dark_Steel", (0.05, 0.09, 0.16, 1.0), roughness=0.25, metallic=0.85),
        "chrome_accent": make_pbr_material("Brushed_Chrome", (0.78, 0.82, 0.88, 1.0), roughness=0.22, metallic=0.92),
        "glass_window": make_pbr_material(
            "Facade_Glass",
            base_color=(0.56, 0.78, 0.96, 1.0),
            roughness=0.05,
            metallic=0.18,
            alpha=0.34,
            ior=1.52,
        ),
        "glass_railing": make_pbr_material(
            "Balcony_Glass",
            base_color=(0.52, 0.74, 0.94, 1.0),
            roughness=0.06,
            metallic=0.12,
            alpha=0.40,
            ior=1.52,
        ),
        "interior_wall": make_pbr_material(
            "Interior_Warm_Plaster",
            base_color=(0.98, 0.89, 0.76, 1.0),
            roughness=0.82,
            emission_color=(1.0, 0.74, 0.42, 1.0),
            emission_strength=0.65,
        ),
        "curtain_drape": make_pbr_material("Sheer_Curtain", (0.92, 0.90, 0.86, 1.0), roughness=0.88),
        "warm_ceiling_glow": make_pbr_material(
            "Warm_Golden_Glow",
            base_color=(1.0, 0.86, 0.58, 1.0),
            roughness=0.15,
            emission_color=(1.0, 0.75, 0.38, 1.0),
            emission_strength=4.8,
        ),
        "bed_linen": make_pbr_material("Room_Bed_Sheet", (0.96, 0.97, 0.99, 1.0), roughness=0.75),
        "bed_blanket": make_pbr_material("Room_Bed_Orange", (0.94, 0.44, 0.12, 1.0), roughness=0.72),
        "sign_orange": make_pbr_material(
            "Sign_Orange_Glow",
            base_color=(0.98, 0.46, 0.10, 1.0),
            roughness=0.20,
            metallic=0.30,
            emission_color=(1.0, 0.48, 0.12, 1.0),
            emission_strength=1.8,
        ),
        "sign_white": make_pbr_material(
            "Sign_Accent_White",
            base_color=(1.0, 0.99, 0.96, 1.0),
            roughness=0.20,
            emission_color=(1.0, 0.95, 0.85, 1.0),
            emission_strength=1.5,
        ),
        "bark": make_pbr_material("Tree_Bark", (0.26, 0.17, 0.10, 1.0), roughness=0.90),
        "foliage_a": make_pbr_material("Foliage_Forest", (0.13, 0.41, 0.16, 1.0), roughness=0.68),
        "foliage_b": make_pbr_material("Foliage_Lush", (0.22, 0.52, 0.22, 1.0), roughness=0.72),
        "pot_ceramic": make_pbr_material("Planter_Pot", (0.86, 0.88, 0.90, 1.0), roughness=0.55),
    }

    # 1. SITE PLINTH, COURTYARD WALKWAY, CURBS & LAWNS
    add_box("Site_Plinth_Base", (17.2, 12.6, 0.45), (0.0, 0.0, -0.225), mats["plinth"], col_site, bevel=0.04)
    add_box("Site_Top_Paved_Deck", (16.6, 12.0, 0.07), (0.0, 0.0, 0.035), mats["paving"], col_site, bevel=0.02)
    add_box("Courtyard_Lawn_L", (4.5, 4.1, 0.10), (-5.5, -3.55, 0.05), mats["lawn"], col_site, bevel=0.02)
    add_box("Courtyard_Lawn_R", (4.5, 4.1, 0.10), (5.5, -3.55, 0.05), mats["lawn"], col_site, bevel=0.02)
    # Stone Planter Curbs framing lawns
    add_box("Planter_Curb_L", (4.68, 4.28, 0.16), (-5.5, -3.55, 0.08), mats["stone_warm"], col_site, bevel=0.02)
    add_box("Planter_Curb_R", (4.68, 4.28, 0.16), (5.5, -3.55, 0.08), mats["stone_warm"], col_site, bevel=0.02)
    # Re-place lawn slightly higher than curb inside
    add_box("Courtyard_Lawn_L_Top", (4.35, 3.95, 0.18), (-5.5, -3.55, 0.09), mats["lawn"], col_site)
    add_box("Courtyard_Lawn_R_Top", (4.35, 3.95, 0.18), (5.5, -3.55, 0.09), mats["lawn"], col_site)

    # Grand Entry Steps & Landing
    add_box("Entry_Step_1", (4.6, 1.4, 0.16), (-0.4, -2.85, 0.08), mats["paving"], col_site, bevel=0.02)
    add_box("Entry_Step_2", (4.2, 1.0, 0.28), (-0.4, -2.35, 0.14), mats["paving"], col_site, bevel=0.02)

    # 2. MAIN BUILDING MASSING
    add_box("Building_Main_Core", (11.6, 5.4, 11.4), (0.0, 1.35, 5.7), mats["concrete_cream"], col_arch, bevel=0.03)
    # Right Stone Architectural Feature Pier (with PG branding)
    add_box("Right_Travertine_Tower", (2.45, 6.45, 12.05), (4.68, 0.85, 6.025), mats["stone_warm"], col_arch, bevel=0.03)
    # Left Navy Architectural Frame Column
    add_box("Left_Navy_Wing", (0.58, 6.5, 11.95), (-5.78, 0.85, 5.975), mats["concrete_slate"], col_arch, bevel=0.025)

    # Vertical Architectural Teak Louvers along Left Bay (all 4 stories)
    for i in range(6):
        fx = -5.28 + i * 0.27
        add_box(
            f"Left_Timber_Fin_{i}",
            size=(0.09, 0.46, 11.35),
            location=(fx, -2.18, 5.75),
            material=mats["timber_soffit"],
            col=col_arch,
        )

    # 3. GROUND FLOOR GRAND RECEPTION LOBBY (Z: 0 -> 3.0m)
    add_box("Lobby_Canopy_Fascia", (5.1, 2.35, 0.30), (-0.45, -2.45, 3.05), mats["concrete_slate"], col_arch, bevel=0.025)
    add_box("Lobby_Canopy_Soffit", (4.8, 2.1, 0.06), (-0.45, -2.45, 2.89), mats["timber_soffit"], col_arch)
    # Canopy recessed spotlights
    for sx in (-1.9, -0.45, 1.0):
        add_cylinder(f"Canopy_Downlight_{sx:.1f}", 0.11, 0.04, (sx, -2.75, 2.86), mats["warm_ceiling_glow"], col_interiors)

    # Steel Canopy Columns with brushed chrome base plates
    for cx, label in ((-2.75, "L"), (1.85, "R")):
        add_box(f"Lobby_Col_{label}", (0.24, 0.24, 2.95), (cx, -3.32, 1.48), mats["steel_dark"], col_arch)
        add_box(f"Lobby_ColBase_{label}", (0.34, 0.34, 0.12), (cx, -3.32, 0.08), mats["chrome_accent"], col_arch)

    # Lobby Warm Illuminated Interior + Reception Counter
    add_box("Lobby_Warm_BackWall", (6.3, 0.18, 2.75), (-0.45, -0.25, 1.45), mats["interior_wall"], col_interiors)
    add_box("Lobby_Ceiling_Cove", (5.6, 1.5, 0.08), (-0.45, -0.85, 2.74), mats["warm_ceiling_glow"], col_interiors)
    add_box("Lobby_Reception_Desk", (2.5, 0.72, 0.98), (-0.45, -0.92, 0.50), mats["timber_soffit"], col_interiors, bevel=0.02)
    add_box("Lobby_Reception_Top", (2.6, 0.80, 0.06), (-0.45, -0.92, 1.0), mats["concrete_cream"], col_interiors)
    # Lobby Glass Facade & Mullions
    add_box("Lobby_Glass", (6.45, 0.06, 2.78), (-0.45, -1.52, 1.45), mats["glass_window"], col_arch)
    for mx in (-3.6, -1.85, -0.45, 0.95, 2.75):
        add_box(f"Lobby_Mullion_{mx:.1f}", (0.09, 0.14, 2.82), (mx, -1.52, 1.46), mats["steel_dark"], col_arch)

    # Ground Entrance Potted Plants
    add_potted_plant("Lobby_Plant_L", (-3.15, -2.55, 0.07), mats, col_foliage, scale=1.05)
    add_potted_plant("Lobby_Plant_R", (2.25, -2.55, 0.07), mats, col_foliage, scale=1.05)

    # 4. RESIDENTIAL FLOORS 1, 2, 3 (Z = 3.0m, 5.85m, 8.70m)
    floor_heights = [3.0, 5.85, 8.70]
    slab_t = 0.26
    room_h = 2.58

    for fl_idx, fz in enumerate(floor_heights):
        floor_num = fl_idx + 1
        # Architectural Slab + Timber Underside + Dark Navy Fascia Trim
        add_box(
            f"Slab_F{floor_num}",
            size=(9.55, 2.5, slab_t),
            location=(-1.1, -1.18, fz + slab_t / 2),
            material=mats["concrete_cream"],
            col=col_arch,
            bevel=0.02,
        )
        add_box(
            f"Timber_Soffit_F{floor_num}",
            size=(9.35, 1.35, 0.05),
            location=(-1.1, -1.72, fz - 0.01),
            material=mats["timber_soffit"],
            col=col_arch,
        )
        add_box(
            f"Navy_Fascia_F{floor_num}",
            size=(9.58, 0.12, slab_t + 0.04),
            location=(-1.1, -2.41, fz + slab_t / 2),
            material=mats["concrete_slate"],
            col=col_arch,
        )

        # Warm Recessed Balcony Ceiling Downlights
        for lx in (-2.6, -1.0, 0.8, 2.4):
            add_cylinder(
                f"Balcony_Light_F{floor_num}_{lx:.1f}",
                0.08,
                0.03,
                (lx, -1.95, fz - 0.03),
                mats["warm_ceiling_glow"],
                col_interiors,
            )

        # Balcony Glass Railings & Dark Anodized Handrails
        rail_z = fz + slab_t + 0.48
        add_box(
            f"Balcony_Glass_F{floor_num}",
            size=(7.15, 0.05, 0.92),
            location=(-0.05, -2.35, rail_z),
            material=mats["glass_railing"],
            col=col_arch,
        )
        add_box(
            f"Balcony_RailTop_F{floor_num}",
            size=(7.25, 0.09, 0.06),
            location=(-0.05, -2.35, fz + slab_t + 0.96),
            material=mats["steel_dark"],
            col=col_arch,
        )
        for px in (-3.6, -1.82, 0.0, 1.78, 3.5):
            add_box(
                f"Balcony_Post_F{floor_num}_{px:.1f}",
                size=(0.06, 0.06, 0.96),
                location=(px, -2.35, rail_z),
                material=mats["steel_dark"],
                col=col_arch,
            )

        # Balcony Planter Pots
        add_potted_plant(
            f"Balcony_Plant_F{floor_num}",
            (3.12, -2.02, fz + slab_t),
            mats,
            col_foliage,
            scale=0.68,
        )

        # Two Glowing PG Room Suites Per Floor
        bay_centers = [-1.88, 1.65]
        for b_idx, bx in enumerate(bay_centers):
            wz = fz + slab_t + room_h / 2
            add_box(
                f"Room_BackWall_F{floor_num}_{b_idx}",
                size=(3.0, 0.14, room_h - 0.08),
                location=(bx, -0.32, wz),
                material=mats["interior_wall"],
                col=col_interiors,
            )
            add_box(
                f"Room_CeilingGlow_F{floor_num}_{b_idx}",
                size=(2.55, 0.72, 0.06),
                location=(bx, -0.78, fz + slab_t + room_h - 0.14),
                material=mats["warm_ceiling_glow"],
                col=col_interiors,
            )
            # Curtains framing left & right of window
            for c_off in (-1.28, 1.28):
                add_box(
                    f"Room_Curtain_F{floor_num}_{b_idx}_{c_off:.1f}",
                    size=(0.38, 0.12, room_h - 0.14),
                    location=(bx + c_off, -1.18, wz),
                    material=mats["curtain_drape"],
                    col=col_interiors,
                )

            # Furnished Beds Inside Room
            for bed_off in (-0.72, 0.72):
                bed_x = bx + bed_off
                bed_z = fz + slab_t + 0.22
                add_box(
                    f"Room_Bed_F{floor_num}_{b_idx}_{bed_off:.1f}",
                    size=(0.82, 0.95, 0.25),
                    location=(bed_x, -0.80, bed_z),
                    material=mats["bed_linen"],
                    col=col_interiors,
                )
                add_box(
                    f"Room_Blanket_F{floor_num}_{b_idx}_{bed_off:.1f}",
                    size=(0.84, 0.56, 0.15),
                    location=(bed_x, -0.94, bed_z + 0.08),
                    material=mats["bed_blanket"],
                    col=col_interiors,
                )

            # Clear Glass Doors + Dark Navy Aluminum Mullions
            add_box(
                f"Room_Glass_F{floor_num}_{b_idx}",
                size=(3.12, 0.06, room_h - 0.06),
                location=(bx, -1.38, wz),
                material=mats["glass_window"],
                col=col_arch,
            )
            for m_off in (-1.54, 0.0, 1.54):
                add_box(
                    f"Room_Mullion_F{floor_num}_{b_idx}_{m_off:.1f}",
                    size=(0.08, 0.14, room_h),
                    location=(bx + m_off, -1.38, wz),
                    material=mats["steel_dark"],
                    col=col_arch,
                )

        # Center Separating Architectural Pier
        add_box(
            f"Pier_Center_F{floor_num}",
            size=(0.48, 1.38, room_h),
            location=(-0.12, -1.58, fz + slab_t + room_h / 2),
            material=mats["concrete_cream"],
            col=col_arch,
            bevel=0.02,
        )

    # 5. ROOFTOP CROWN SLAB, LOUNGE PERGOLA & PARAPET (Z = 11.45m+)
    roof_z = 11.45
    add_box("Roof_Slab_Main", (11.9, 6.85, 0.34), (0.0, 0.85, roof_z + 0.17), mats["concrete_cream"], col_arch, bevel=0.03)
    add_box("Roof_Timber_Soffit", (9.4, 1.45, 0.06), (-1.05, -1.85, roof_z - 0.02), mats["timber_soffit"], col_arch)
    add_box("Roof_Navy_Crown", (11.94, 6.89, 0.16), (0.0, 0.85, roof_z + 0.40), mats["concrete_slate"], col_arch, bevel=0.02)
    add_box("Roof_Glass_Parapet", (9.2, 0.05, 0.58), (-1.1, -2.48, roof_z + 0.72), mats["glass_railing"], col_arch)

    # Rooftop Pergola Lounge Beams & Teak Slats
    add_box("Pergola_Beam_L", (0.16, 4.3, 0.22), (-3.8, 0.55, roof_z + 1.52), mats["steel_dark"], col_arch)
    add_box("Pergola_Beam_R", (0.16, 4.3, 0.22), (2.2, 0.55, roof_z + 1.52), mats["steel_dark"], col_arch)
    for px in (-3.8, 2.2):
        for py in (-1.35, 2.45):
            add_box(f"Pergola_Post_{px:.0f}_{py:.0f}", (0.16, 0.16, 1.25), (px, py, roof_z + 0.90), mats["steel_dark"], col_arch)
    for k in range(9):
        ly = -1.35 + k * 0.48
        add_box(f"Pergola_Slat_{k}", (6.4, 0.11, 0.14), (-0.8, ly, roof_z + 1.65), mats["timber_soffit"], col_arch)

    # 6. 3D ARCHITECTURAL "PG" MONOGRAM SIGNAGE ON TRAVERTINE TOWER
    add_box("Sign_Backing_Plate", (1.75, 0.14, 1.22), (4.68, -2.42, 10.22), mats["concrete_slate"], col_arch, bevel=0.03)
    bpy.ops.object.text_add(location=(4.04, -2.51, 9.90), rotation=(math.radians(90), 0.0, 0.0))
    txt_obj = bpy.context.active_object
    txt_obj.name = "PG_Sign_3D"
    txt_obj.data.body = "PG"
    txt_obj.data.size = 0.92
    txt_obj.data.extrude = 0.09
    txt_obj.data.bevel_depth = 0.015
    bpy.ops.object.convert(target="MESH")
    txt_obj.data.materials.append(mats["sign_orange"])
    link_to_collection(txt_obj, col_arch)

    add_box("Sign_Light_Bar", (1.42, 0.08, 0.07), (4.68, -2.48, 9.75), mats["sign_white"], col_interiors)

    # Warm Vertical Wall-Washer Lights on Right Stone Tower
    for wz in (2.2, 5.2, 8.2):
        add_box(f"Tower_Sconce_{wz:.1f}", (0.18, 0.10, 0.28), (4.68, -2.42, wz), mats["steel_dark"], col_arch)
        add_box(f"Tower_SconceGlow_{wz:.1f}", (0.14, 0.08, 0.20), (4.68, -2.46, wz), mats["warm_ceiling_glow"], col_interiors)

    # 7. ORGANIC MULTI-BRANCH LANDSCAPE TREES & BOLLARD WALKWAY LIGHTS
    add_detailed_tree("Tree_Front_L", (-6.2, -3.55, 0.15), 1.32, mats, col_foliage, seed=101)
    add_detailed_tree("Tree_Rear_L", (-6.9, 1.85, 0.06), 1.52, mats, col_foliage, seed=202)
    add_detailed_tree("Tree_Front_R", (6.2, -3.35, 0.15), 1.26, mats, col_foliage, seed=303)
    add_detailed_tree("Tree_Rear_R", (6.9, 1.95, 0.06), 1.48, mats, col_foliage, seed=404)

    for lx in (-2.25, 1.45):
        for ly in (-3.65, -4.95):
            add_cylinder(f"Bollard_Post_{lx:.1f}_{ly:.1f}", 0.065, 0.58, (lx, ly, 0.34), mats["steel_dark"], col_site)
            add_cylinder(f"Bollard_Lamp_{lx:.1f}_{ly:.1f}", 0.07, 0.14, (lx, ly, 0.65), mats["warm_ceiling_glow"], col_interiors)

    # 8. SAVE .BLEND & EXPORT .GLB
    os.makedirs(os.path.dirname(OUT_BLEND), exist_ok=True)
    os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)

    bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)
    print(f"Saved Blender scene: {OUT_BLEND}")

    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
        export_normals=True,
        export_texcoords=True,
    )
    print(f"Exported WebGL GLB: {OUT_GLB}")


if __name__ == "__main__":
    build_pg_residence()
