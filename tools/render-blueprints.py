"""Optional offline geometry review with Blender, not a game screenshot.

Run:
  node tools/export-blueprints.mjs > /tmp/silent-vector-ships.json
  blender -b -t 4 -P tools/render-blueprints.py -- /tmp/silent-vector-ships.json /tmp/silent-vector-previews
"""
import bpy, sys, json, math, os
from mathutils import Vector, Matrix
argv=sys.argv[sys.argv.index('--')+1:]
blueprints=json.load(open(argv[0]))
output=argv[1];os.makedirs(output,exist_ok=True)
palette={"hull":0x7d8989,"armour":0x485962,"frame":0x71818a,"tank":0x8c8c78,"ceramic":0xa3a9a4,"copper":0xb0845f,"radiator":0x26383d,"dark":0x111c23,"exhaust":0xa5d9f2,"signal":0xf6c588,"mark":0xc7a76a,"dish":0x929c9d}
def rgba(hexvalue): return tuple(((hexvalue>>shift)&255)/255 for shift in (16,8,0))+(1,)
def mesh_object(name,verts,faces):
    mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.update()
    obj=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(obj);return obj
def hull(sections):
    verts=[(math.cos((i+.5)*math.tau/8)*rx,math.sin((i+.5)*math.tau/8)*ry,z) for z,rx,ry in sections for i in range(8)]
    faces=[]
    for j in range(len(sections)-1):
        for i in range(8):faces.append((j*8+i,j*8+(i+1)%8,(j+1)*8+(i+1)%8,(j+1)*8+i))
    faces.extend([tuple(reversed(range(8))),tuple(range(len(verts)-8,len(verts)))])
    return mesh_object("faceted pressure shell",verts,faces)
def dish(radius,depth):
    verts=[];faces=[];n=20
    for ring in range(7):
        r=ring/6
        for i in range(n):
            a=i*math.tau/n;verts.append((math.cos(a)*r*radius,r*r*depth,math.sin(a)*r*radius))
    for j in range(6):
        for i in range(n):faces.append((j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i))
    return mesh_object("parabolic receiver",verts,faces)
def build(part):
    kind,p,d=part["kind"],part["p"],part["dimensions"]
    rot=part["rotation"]
    if kind=='beam':
        a,b,w,h=Vector(d[0]),Vector(d[1]),d[2],d[3];delta=b-a
        bpy.ops.mesh.primitive_cube_add(size=1,location=(a+b)/2);obj=bpy.context.object
        obj.dimensions=(w,h,delta.length);obj.rotation_mode='QUATERNION';obj.rotation_quaternion=delta.to_track_quat('Z','Y')
    elif kind=='box':
        bpy.ops.mesh.primitive_cube_add(size=1,location=p);obj=bpy.context.object;obj.dimensions=d;obj.rotation_euler=rot
    elif kind=='cylinder':
        back,front,length,axis=d;bpy.ops.mesh.primitive_cone_add(vertices=12,radius1=front,radius2=back,depth=length,location=p);obj=bpy.context.object
        if axis=='y':obj.rotation_euler.x=-math.pi/2
    elif kind=='ring':
        bpy.ops.mesh.primitive_torus_add(major_radius=d[0],minor_radius=.085*d[0],major_segments=20,minor_segments=6,location=p);obj=bpy.context.object
    elif kind=='hull':
        obj=hull(d);obj.location=p;obj.rotation_euler=rot
    elif kind=='dish':
        obj=dish(*d);obj.location=p;obj.rotation_euler=rot
    else:raise RuntimeError(kind)
    obj.name=part['role'];obj.data.materials.append(materials[part['material']]);return obj
# Three's Y-up coordinates become Blender's Z-up coordinates.
conversion=Matrix.Rotation(math.pi/2,4,'X')
for type,parts in blueprints.items():
    bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
    materials={}
    for name,color in palette.items():
        mat=bpy.data.materials.get(name) or bpy.data.materials.new(name);mat.diffuse_color=rgba(color);materials[name]=mat
    objects=[build(p) for p in parts];bpy.context.view_layer.update()
    for obj in objects:obj.matrix_world=conversion@obj.matrix_world
    bpy.context.view_layer.update()
    coords=[obj.matrix_world@Vector(corner) for obj in objects for corner in obj.bound_box]
    lo=Vector(tuple(min(p[i] for p in coords) for i in range(3)));hi=Vector(tuple(max(p[i] for p in coords) for i in range(3)))
    center=(lo+hi)/2;size=(hi-lo).length
    bpy.ops.object.camera_add(location=center+Vector((1.15,1.52,.91)).normalized()*size*2.4)
    cam=bpy.context.object;cam.rotation_euler=(center-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.type='ORTHO';cam.data.ortho_scale=size*1.10
    scene=bpy.context.scene;scene.camera=cam;scene.render.engine='BLENDER_WORKBENCH';scene.render.resolution_x=640;scene.render.resolution_y=480;scene.render.resolution_percentage=100
    scene.display.shading.light='STUDIO';scene.display.shading.color_type='MATERIAL';scene.display.shading.show_shadows=True;scene.display.shading.show_cavity=True;scene.display.shading.cavity_type='BOTH';scene.display.shading.show_specular_highlight=True
    scene.display.shading.background_type='WORLD';scene.world.color=(.028,.038,.047)
    scene.render.image_settings.file_format='PNG';scene.render.filepath=os.path.join(output,type+'.png')
    bpy.ops.render.render(write_still=True)
