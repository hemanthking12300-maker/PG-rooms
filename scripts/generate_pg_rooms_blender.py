"""
Generates 5 neat, realistic architectural isometric cutaway PG room 3D models
(1-Sharing through 5-Sharing) in Blender 5.3+ with packed PBR wood/fabric/plaster
textures, beveled furniture, fluted wood accent walls, curtains, study workstation,
wardrobes, split AC, and named bed slots (Bed_Blanket_1..N) so Three.js can
dynamically sync live occupancy status.
"""

import math
import os
import random
import bpy

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.abspath(os.path.join(SCRIPT_DIR, ".."))
OUT_MODELS_DIR = os.path.join(ROOT_DIR, "client", "public", "models")
OUT_BLEND_DIR = os.path.join(ROOT_DIR, "scripts", "blender")


BED_LAYOUTS = {
    1: [{"x": 0.0, "y": 0.55, "rot_z": 0.0, "scale_x": 1.42}],
    2: [
        {"x": -1.55, "y": 0.30, "rot_z": -math.pi / 2, "scale_x": 1.05},
        {"x": 1.55, "y": 0.30, "rot_z": math.pi / 2, "scale_x": 1.05},
    ],
    3: [
        {"x": -1.62, "y": 0.85, "rot_z": -math.pi / 2, "scale_x": 0.96},
        {"x": 0.0, "y": 1.10, "rot_z": 0.0, "scale_x": 0.96},
        {"x": 1.62, "y": 0.85, "rot_z": math.pi / 2, "scale_x": 0.96},
    ],
    4: [
        {"x": -1.62, "y": 0.95, "rot_z": -math.pi / 2, "scale_x": 0.92},
        {"x": 1.62, "y": 0.95, "rot_z": math.pi / 2, "scale_x": 0.92},
        {"x": -1.62, "y": -0.78, "rot_z": -math.pi / 2, "scale_x": 0.92},
        {"x": 1.62, "y": -0.78, "rot_z": math.pi / 2, "scale_x": 0.92},
    ],
    5: [
        {"x": -1.65, "y": 1.05, "rot_z": -math.pi / 2, "scale_x": 0.86},
        {"x": 0.0, "y": 1.15, "rot_z": 0.0, "scale_x": 0.86},
        {"x": 1.65, "y": 1.05, "rot_z": math.pi / 2, "scale_x": 0.86},
        {"x": -1.65, "y": -0.78, "rot_z": -math.pi / 2, "scale_x": 0.86},
        {"x": 1.65, "y": -0.78, "rot_z": math.pi / 2, "scale_x": 0.86},
    ],
}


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


def make_textured_pbr_material(name, image, roughness=0.55, metallic=0.0, uv_scale=(1.0, 1.0)):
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


def create_room_textures():
    rng = random.Random(77)

    # Warm Oak Parquet Plank Flooring
    oak_img = generate_image_texture(
        "Room_Oak_Floor",
        256,
        256,
        lambda u, v, x, y: (
            (0.45, 0.30, 0.16)
            if (y % 32 < 2 or (x + (y // 32) * 80) % 128 < 2)
            else (
                0.76 + math.sin(u * 35 + v * 6) * 0.04 + ((y // 32) % 3) * 0.02 + rng.uniform(-0.015, 0.015),
                0.56 + math.sin(u * 35 + v * 6) * 0.03 + ((y // 32) % 3) * 0.015 + rng.uniform(-0.01, 0.01),
                0.34 + math.sin(u * 35 + v * 6) * 0.02 + ((y // 32) % 3) * 0.01,
            )
        ),
    )

    # Woven Area Rug with clean Navy/Cream Geometric Border
    def rug_pixel(u, v, x, y):
        border = u < 0.07 or u > 0.93 or v < 0.08 or v > 0.92
        inner_border = (0.09 < u < 0.12 or 0.88 < u < 0.91 or 0.10 < v < 0.13 or 0.87 < v < 0.90)
        weave = ((x + y) % 4 == 0) * 0.03
        if border:
            return (0.12, 0.21, 0.35)
        if inner_border:
            return (0.94, 0.56, 0.25)
        return (0.88 - weave, 0.91 - weave, 0.95 - weave)

    rug_img = generate_image_texture("Room_Woven_Rug", 256, 256, rug_pixel)

    # Architectural Soft Wall Plaster
    plaster_img = generate_image_texture(
        "Room_Wall_Plaster",
        256,
        256,
        lambda u, v, x, y: (
            0.96 + rng.uniform(-0.012, 0.012),
            0.96 + rng.uniform(-0.012, 0.012),
            0.95 + rng.uniform(-0.012, 0.012),
        ),
    )

    return {"oak": oak_img, "rug": rug_img, "plaster": plaster_img}


def ensure_collection(name):
    col = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(col)
    return col


def link_to_collection(obj, col):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)


def add_box(name, size, location, material, col, bevel=0.0, rotation=(0.0, 0.0, 0.0), parent=None):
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
    if parent is not None:
        obj.parent = parent
    return obj


def add_cylinder(name, radius, depth, location, material, col, vertices=16, rotation=(0.0, 0.0, 0.0), smooth=True, parent=None):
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
    if parent is not None:
        obj.parent = parent
    return obj


def add_bed_unit(slot_index, cfg, mats, col):
    """Builds a sculpted, beveled PG bed with uniquely named Bed_Blanket_<slot> for live state sync."""
    parent = bpy.data.objects.new(f"Bed_Slot_{slot_index}", None)
    parent.location = (cfg["x"], cfg["y"], 0.04)
    parent.rotation_euler = (0.0, 0.0, cfg["rot_z"])
    col.objects.link(parent)

    sx = cfg["scale_x"]

    # Tapered oak wooden bed legs
    for lx in (-0.42 * sx, 0.42 * sx):
        for ly in (-0.70, 0.70):
            add_cylinder(
                f"Bed_{slot_index}_Leg_{lx:.2f}_{ly:.2f}",
                radius=0.032,
                depth=0.14,
                location=(lx, ly, 0.07),
                material=mats["oak_dark"],
                col=col,
                parent=parent,
            )

    # Beveled Oak Bed Base Frame
    add_box(
        f"Bed_{slot_index}_Frame",
        size=(0.94 * sx, 1.62, 0.14),
        location=(0.0, 0.0, 0.18),
        material=mats["oak_dark"],
        col=col,
        bevel=0.02,
        parent=parent,
    )

    # Upholstered Headboard Panel with Cushion
    add_box(
        f"Bed_{slot_index}_Headboard_Wood",
        size=(0.98 * sx, 0.09, 0.64),
        location=(0.0, 0.78, 0.42),
        material=mats["oak_dark"],
        col=col,
        bevel=0.02,
        parent=parent,
    )
    add_box(
        f"Bed_{slot_index}_Headboard_Pad",
        size=(0.86 * sx, 0.05, 0.34),
        location=(0.0, 0.72, 0.50),
        material=mats["curtain"],
        col=col,
        bevel=0.02,
        parent=parent,
    )

    # Plush Rounded Mattress
    add_box(
        f"Bed_{slot_index}_Mattress",
        size=(0.86 * sx, 1.50, 0.15),
        location=(0.0, -0.02, 0.29),
        material=mats["mattress"],
        col=col,
        bevel=0.03,
        parent=parent,
    )

    # Named Textured Blanket Mesh (dynamically colored by Room3DViewer.jsx!)
    blanket_mat = make_pbr_material(
        f"Bed_Blanket_Mat_{slot_index}",
        base_color=(0.08, 0.22, 0.42, 1.0),
        roughness=0.76,
    )
    add_box(
        f"Bed_Blanket_{slot_index}",
        size=(0.90 * sx, 1.02, 0.10),
        location=(0.0, -0.25, 0.34),
        material=blanket_mat,
        col=col,
        bevel=0.03,
        parent=parent,
    )

    # Crisp Folded Top Sheet Trim & Throw Runner
    add_box(
        f"Bed_{slot_index}_SheetTrim",
        size=(0.905 * sx, 0.16, 0.105),
        location=(0.0, 0.25, 0.345),
        material=mats["mattress"],
        col=col,
        bevel=0.02,
        parent=parent,
    )

    # Twin Soft Pillows
    for p_off in (-0.19 * sx, 0.19 * sx):
        add_box(
            f"Bed_{slot_index}_Pillow_{p_off:.2f}",
            size=(0.34 * sx, 0.28, 0.095),
            location=(p_off, 0.53, 0.40),
            material=mats["pillow"],
            col=col,
            bevel=0.03,
            rotation=(0.14, 0.0, 0.0),
            parent=parent,
        )


def build_room_model(capacity):
    clear_scene()
    col_room = ensure_collection(f"PG_Room_{capacity}_Sharing")
    textures = create_room_textures()

    mats = {
        "base_slate": make_pbr_material("Cutaway_Slate", (0.06, 0.12, 0.22, 1.0), roughness=0.62, metallic=0.15),
        "oak_floor": make_textured_pbr_material("Oak_Parquet", textures["oak"], roughness=0.40, uv_scale=(2.2, 2.2)),
        "oak_dark": make_pbr_material("Warm_Walnut", (0.44, 0.26, 0.13, 1.0), roughness=0.42),
        "oak_light": make_pbr_material("Natural_Oak", (0.68, 0.48, 0.28, 1.0), roughness=0.45),
        "rug": make_textured_pbr_material("Area_Rug", textures["rug"], roughness=0.92),
        "wall_plaster": make_textured_pbr_material("Plaster_Wall", textures["plaster"], roughness=0.84),
        "accent_wall": make_pbr_material("Ice_Blue_Accent", (0.85, 0.91, 0.98, 1.0), roughness=0.76),
        "steel_navy": make_pbr_material("Navy_Metal", (0.06, 0.13, 0.25, 1.0), roughness=0.28, metallic=0.78),
        "chrome": make_pbr_material("Brushed_Chrome", (0.76, 0.80, 0.86, 1.0), roughness=0.22, metallic=0.92),
        "glass": make_pbr_material("Window_Glass", (0.74, 0.89, 0.99, 1.0), roughness=0.05, metallic=0.1, alpha=0.32),
        "curtain": make_pbr_material("Soft_Curtain", (0.94, 0.93, 0.90, 1.0), roughness=0.88),
        "mattress": make_pbr_material("Quilted_Mattress", (0.98, 0.98, 0.99, 1.0), roughness=0.74),
        "pillow": make_pbr_material("Plush_Pillow", (0.96, 0.97, 0.99, 1.0), roughness=0.82),
        "ac_white": make_pbr_material("AC_White", (0.97, 0.98, 1.0, 1.0), roughness=0.26),
        "led_green": make_pbr_material("AC_LED", (0.06, 0.72, 0.50, 1.0), emission_color=(0.06, 0.72, 0.50, 1.0), emission_strength=2.2),
        "laptop_glow": make_pbr_material("Laptop_Screen", (0.12, 0.35, 0.72, 1.0), emission_color=(0.25, 0.55, 0.98, 1.0), emission_strength=1.4),
        "lamp_glow": make_pbr_material("Warm_Lamp", (1.0, 0.90, 0.68, 1.0), emission_color=(1.0, 0.80, 0.45, 1.0), emission_strength=2.4),
        "orange_accent": make_pbr_material("Orange_Accent", (0.96, 0.45, 0.10, 1.0), roughness=0.45),
        "pot": make_pbr_material("Ceramic_Pot", (0.93, 0.95, 0.97, 1.0), roughness=0.48),
        "leaf_a": make_pbr_material("Leaf_Deep", (0.08, 0.46, 0.24, 1.0), roughness=0.62),
        "leaf_b": make_pbr_material("Leaf_Bright", (0.16, 0.58, 0.30, 1.0), roughness=0.65),
        "chair_fabric": make_pbr_material("Chair_Navy", (0.08, 0.16, 0.32, 1.0), roughness=0.72),
    }

    # 1. BEVELED ARCHITECTURAL FLOOR PLINTH + OAK PARQUET + AREA RUG
    add_box("Floor_Slate_Plinth", (5.40, 4.80, 0.30), (0.0, 0.0, -0.15), mats["base_slate"], col_room, bevel=0.03)
    add_box("Floor_Oak_Parquet", (5.16, 4.56, 0.08), (0.0, 0.0, 0.04), mats["oak_floor"], col_room, bevel=0.015)
    add_box("Woven_Center_Rug", (2.25, 1.65, 0.024), (0.0, -0.35, 0.092), mats["rug"], col_room, bevel=0.008)

    # 2. CUTAWAY ARCHITECTURAL WALLS + BASEBOARDS + FLUTED WOOD ACCENT PANEL
    # Back Wall (Y = +2.24)
    add_box("Wall_Back", (5.32, 0.18, 2.22), (0.0, 2.24, 1.11), mats["wall_plaster"], col_room, bevel=0.015)
    add_box("Baseboard_Back", (5.18, 0.04, 0.13), (0.0, 2.13, 0.14), mats["oak_dark"], col_room)
    add_box("WallCap_Back", (5.36, 0.22, 0.06), (0.0, 2.24, 2.24), mats["base_slate"], col_room, bevel=0.01)

    # Left Wall (X = -2.59)
    add_box("Wall_Left", (0.18, 4.72, 2.22), (-2.59, -0.02, 1.11), mats["wall_plaster"], col_room, bevel=0.015)
    add_box("Baseboard_Left", (0.04, 4.58, 0.13), (-2.48, -0.02, 0.14), mats["oak_dark"], col_room)
    add_box("WallCap_Left", (0.22, 4.76, 0.06), (-2.59, -0.02, 2.24), mats["base_slate"], col_room, bevel=0.01)

    # Architectural Accent Feature Panel + Vertical Fluted Wood Slats (Right Back Bay)
    add_box("Back_Accent_Panel", (1.68, 0.03, 1.98), (1.42, 2.13, 1.10), mats["accent_wall"], col_room)
    for k in range(7):
        sx = 0.72 + k * 0.11
        add_box(f"Fluted_Slat_{k}", (0.045, 0.035, 1.92), (sx, 2.11, 1.10), mats["oak_light"], col_room, bevel=0.005)

    # 3. RECESSED ARCHITECTURAL WINDOW + SHEER CURTAINS + WINDOW SILL
    win_x, win_y, win_z = -0.35, 2.13, 1.25
    add_box("Window_Frame_Outer", (1.58, 0.09, 1.16), (win_x, win_y, win_z), mats["steel_navy"], col_room, bevel=0.01)
    add_box("Window_Glass_Pane", (1.44, 0.04, 1.02), (win_x, win_y, win_z), mats["glass"], col_room)
    add_box("Window_Mullion_Center", (0.05, 0.10, 1.04), (win_x, win_y, win_z), mats["steel_navy"], col_room)
    add_box("Window_Sill", (1.66, 0.16, 0.045), (win_x, win_y - 0.03, win_z - 0.59), mats["oak_light"], col_room, bevel=0.008)
    # Draped Curtains on left & right of window
    add_box("Curtain_Rod", (1.92, 0.025, 0.025), (win_x, win_y - 0.09, win_z + 0.64), mats["chrome"], col_room)
    add_box("Curtain_Left", (0.28, 0.09, 1.48), (win_x - 0.82, win_y - 0.08, 1.18), mats["curtain"], col_room, bevel=0.02)
    add_box("Curtain_Right", (0.28, 0.09, 1.48), (win_x + 0.82, win_y - 0.08, 1.18), mats["curtain"], col_room, bevel=0.02)

    # 4. SPLIT AC UNIT ON RIGHT BACK WALL
    add_box("AC_Body", (1.06, 0.24, 0.30), (1.52, 2.02, 1.82), mats["ac_white"], col_room, bevel=0.04)
    add_box("AC_Vent_Louver", (0.94, 0.04, 0.05), (1.52, 1.89, 1.71), mats["steel_navy"], col_room)
    add_box("AC_Status_LED", (0.035, 0.02, 0.02), (1.92, 1.89, 1.77), mats["led_green"], col_room)

    # 5. FRAMED ARTWORK + FLOATING BOOKSHELF ON LEFT WALL
    add_box("Art_Frame_1", (0.05, 0.50, 0.62), (-2.47, -0.15, 1.38), mats["steel_navy"], col_room, bevel=0.008)
    add_box("Art_Canvas_1", (0.06, 0.38, 0.50), (-2.46, -0.15, 1.38), mats["orange_accent"], col_room)
    add_box("Floating_Shelf", (0.24, 0.92, 0.045), (-2.38, 0.82, 1.38), mats["oak_light"], col_room, bevel=0.008)
    for b_idx, (by, bh, mat_key) in enumerate(((0.62, 0.22, "steel_navy"), (0.70, 0.25, "orange_accent"), (0.78, 0.19, "oak_dark"))):
        add_box(f"Shelf_Book_{b_idx}", (0.16, 0.055, bh), (-2.38, by, 1.40 + bh / 2), mats[mat_key], col_room, bevel=0.005)

    # 6. DOUBLE-DOOR OAK WARDROBE (BACK-LEFT CORNER)
    add_box("Wardrobe_Body", (0.62, 1.00, 1.66), (-2.16, 1.56, 0.91), mats["oak_light"], col_room, bevel=0.02)
    add_box("Wardrobe_Door_Seam", (0.02, 0.015, 1.58), (-1.85, 1.56, 0.91), mats["oak_dark"], col_room)
    for hy in (1.50, 1.62):
        add_box(f"Wardrobe_Handle_{hy:.2f}", (0.03, 0.028, 0.28), (-1.83, hy, 0.96), mats["chrome"], col_room, bevel=0.005)

    # 7. INDOOR CERAMIC POTTED PLANT (FRONT-LEFT)
    add_cylinder("Plant_Pot", 0.17, 0.30, (-2.12, -1.78, 0.23), mats["pot"], col_room, vertices=16)
    for l_idx in range(7):
        ang = (l_idx / 7.0) * math.pi * 2
        bpy.ops.mesh.primitive_cone_add(
            vertices=8,
            radius1=0.09,
            radius2=0.01,
            depth=0.38,
            location=(-2.12 + math.cos(ang) * 0.11, -1.78 + math.sin(ang) * 0.11, 0.48),
            rotation=(-math.sin(ang) * 0.42, math.cos(ang) * 0.42, ang),
        )
        leaf = bpy.context.active_object
        leaf.name = f"Plant_Leaf_{l_idx}"
        for p in leaf.data.polygons:
            p.use_smooth = True
        leaf.data.materials.append(mats["leaf_a"] if l_idx % 2 == 0 else mats["leaf_b"])
        link_to_collection(leaf, col_room)

    # 8. MODERN STUDY WORKSTATION (FRONT-CENTER)
    desk_y = -1.25 if capacity == 1 else -1.35
    desk_pos = (0.12, desk_y, 0.06)
    desk_root = bpy.data.objects.new("Study_Workstation", None)
    desk_root.location = desk_pos
    col_room.objects.link(desk_root)

    add_box("Desk_Top", (1.16, 0.62, 0.06), (0.0, 0.0, 0.56), mats["oak_light"], col_room, bevel=0.015, parent=desk_root)
    for lx in (-0.50, 0.50):
        for ly in (-0.25, 0.25):
            add_box(f"Desk_Leg_{lx:.2f}_{ly:.2f}", (0.045, 0.045, 0.54), (lx, ly, 0.27), mats["steel_navy"], col_room, bevel=0.005, parent=desk_root)

    # Laptop + Glowing Display
    add_box("Laptop_Base", (0.36, 0.24, 0.022), (-0.08, -0.02, 0.60), mats["chrome"], col_room, bevel=0.004, parent=desk_root)
    add_box("Laptop_Screen", (0.36, 0.018, 0.24), (-0.08, 0.10, 0.72), mats["laptop_glow"], col_room, bevel=0.004, rotation=(-0.16, 0.0, 0.0), parent=desk_root)

    # Warm Glowing Study Lamp
    add_cylinder("Lamp_Base", 0.085, 0.03, (0.38, 0.12, 0.605), mats["steel_navy"], col_room, parent=desk_root)
    add_cylinder("Lamp_Stem", 0.014, 0.28, (0.38, 0.12, 0.75), mats["steel_navy"], col_room, parent=desk_root)
    bpy.ops.mesh.primitive_cone_add(vertices=16, radius1=0.105, radius2=0.055, depth=0.13, location=(0.38, 0.08, 0.89))
    shade = bpy.context.active_object
    shade.name = "Lamp_Shade"
    for p in shade.data.polygons:
        p.use_smooth = True
    shade.data.materials.append(mats["lamp_glow"])
    link_to_collection(shade, col_room)
    shade.parent = desk_root

    # Ergonomic Swivel Chair
    add_box("Chair_Seat", (0.40, 0.40, 0.065), (0.0, -0.44, 0.37), mats["chair_fabric"], col_room, bevel=0.02, parent=desk_root)
    add_box("Chair_Back", (0.40, 0.055, 0.40), (0.0, -0.62, 0.58), mats["chair_fabric"], col_room, bevel=0.02, parent=desk_root)
    add_cylinder("Chair_Pedestal", 0.04, 0.34, (0.0, -0.44, 0.18), mats["steel_navy"], col_room, parent=desk_root)
    add_cylinder("Chair_BaseDisk", 0.18, 0.03, (0.0, -0.44, 0.03), mats["steel_navy"], col_room, parent=desk_root)

    # 9. SCULPTED BEDS FOR THIS SHARING TIER (1..5)
    layout = BED_LAYOUTS[capacity]
    for idx, cfg in enumerate(layout, start=1):
        add_bed_unit(idx, cfg, mats, col_room)

    # 10. SAVE .BLEND & EXPORT .GLB
    os.makedirs(OUT_BLEND_DIR, exist_ok=True)
    os.makedirs(OUT_MODELS_DIR, exist_ok=True)

    blend_path = os.path.join(OUT_BLEND_DIR, f"pg_room_{capacity}.blend")
    glb_path = os.path.join(OUT_MODELS_DIR, f"pg-room-{capacity}.glb")

    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
        export_normals=True,
        export_texcoords=True,
    )
    print(f"Exported {capacity}-Sharing GLB: {glb_path}")


if __name__ == "__main__":
    for cap in (1, 2, 3, 4, 5):
        build_room_model(cap)
