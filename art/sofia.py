"""Original stylized Sofia diorama. Run from repository root with Blender 5 in background mode."""
import bpy, bmesh, sys, os, random, math
from mathutils import Vector
from math import sin, cos, pi
from functools import lru_cache

args=sys.argv[sys.argv.index('--')+1:]
night='night' in args
draft='draft' in args
random.seed(31)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.engine='CYCLES'
scene.cycles.samples=6 if draft else 36
scene.cycles.use_denoising=True
scene.cycles.max_bounces=4
scene.render.film_transparent=True
scene.render.threads_mode='FIXED'
scene.render.threads=6
scene.render.resolution_x=850 if draft else 1700
scene.render.resolution_y=680 if draft else 1360
scene.render.resolution_percentage=100
scene.render.image_settings.file_format='WEBP'
scene.render.image_settings.color_mode='RGBA'
scene.render.image_settings.quality=94
scene.render.filepath=os.path.abspath(args[0])
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - High Contrast'
scene.view_settings.exposure=0.25
world=bpy.data.worlds.new('Atmosphere')
scene.world=world
bg=world.node_tree.nodes.get('Background')
bg.inputs[0].default_value=(0.2,0.31,0.7,1) if night else (0.78,0.87,1.0,1)
bg.inputs[1].default_value=0.56 if night else 0.84

def light(name,typ,loc,power,color,size):
    data=bpy.data.lights.new(name,typ)
    obj=bpy.data.objects.new(name,data)
    scene.collection.objects.link(obj)
    obj.location=loc
    data.energy=power
    data.color=color
    if typ=='SUN':
        data.angle=size
        obj.rotation_euler=Vector(loc).to_track_quat('Z','Y').to_euler()
    else:
        data.shadow_soft_size=size

light('Key','SUN',(-6,-9,12),1.2 if night else 5,(.35,.49,1) if night else (1,.83,.65),.14)
light('Rim','SUN',(1,6,6),1.5 if night else 1,(.54,.64,1) if night else (1,.94,.88),.35)
camera=bpy.data.cameras.new('Axonometric')
cam=scene.camera=bpy.data.objects.new('City view',camera)
scene.collection.objects.link(cam)
cam.location=(17,-23,20)
cam.rotation_euler=(Vector((0,0,1.8))-cam.location).to_track_quat('-Z','Y').to_euler()
camera.type='ORTHO'
camera.ortho_scale=22.95
ivory='FFF0CC'; white='FFFAEE'; plaster='EDCAA2'; red='BB4335'; roof='D84E2D'; slate='3E5164'
glass='385570'; ink='233349'; steel='66818B'; gold='E99D2F'; bronze='337578'; wood='9A512F'
lit='FFB243' if night else '537999'
def linear(value):
    return [((int(value[i:i+2],16)/255+.055)/1.055)**2.4 for i in [0,2,4]]
@lru_cache(None)
def material(key):
    mat=bpy.data.materials.new(key)
    node=mat.node_tree.nodes.get('Principled BSDF')
    node.inputs['Base Color'].default_value=(*linear(key),1)
    node.inputs['Roughness'].default_value=.65
    if night and key in (lit,'FFEA92'):
        node.inputs['Emission Color'].default_value=(*linear(key),1)
        node.inputs['Emission Strength'].default_value=3 if key==lit else 6
    return mat

@lru_cache(None)
def shape(kind,a,b,c,col,bevel):
    mesh=bpy.data.meshes.new(kind)
    bm=bmesh.new()
    if kind=='box':
        bmesh.ops.create_cube(bm,size=1)
        bmesh.ops.scale(bm,vec=(a,b,c),verts=bm.verts[:])
        if bevel:
            bmesh.ops.bevel(bm,geom=bm.edges[:],offset=min(bevel,min(a,b,c)*.45),segments=3,affect='EDGES')
    elif kind=='ball':
        bmesh.ops.create_icosphere(bm,subdivisions=3,radius=1)
        bmesh.ops.scale(bm,vec=(a,b,c),verts=bm.verts[:])
        for f in bm.faces: f.smooth=True
    else:
        bmesh.ops.create_cone(bm,cap_ends=True,segments=24,radius1=a,radius2=b,depth=c)
        for f in bm.faces: f.smooth=len(f.verts)==4
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(material(col))
    return mesh

def place(mesh,x,y,z,rot=(0,0,0)):
    obj=bpy.data.objects.new(mesh.name,mesh)
    scene.collection.objects.link(obj)
    obj.location=(x,y,z)
    obj.rotation_euler=rot
    return obj

def box(x,y,z,w,d,h,col,r=.018,rot=(0,0,0)):
    return place(shape('box',w,d,h,col,r),x,y,z,rot)
def ball(x,y,z,r,col,h=1):
    return place(shape('ball',r,r,r*h,col,0),x,y,z)
def cyl(x,y,z,r,h,col,top=None):
    return place(shape('cyl',r,top if top is not None else r,h,col,0),x,y,z)
def beam(a,b,r,col):
    v=Vector(b)-Vector(a)
    return place(shape('cyl',r,r,v.length,col,0),*((Vector(a)+Vector(b))*.5),v.to_track_quat('Z','Y').to_euler())
def hip(x,y,z,w,d,h,col,flat=.38):
    mesh=bpy.data.meshes.new('Roof')
    pts=[(a*w*s/2,b*d*s/2,t) for s,t in [(1,0),(flat,h)] for a,b in [(-1,-1),(1,-1),(1,1),(-1,1)]]
    mesh.from_pydata(pts,[],[(i,(i+1)%4,(i+1)%4+4,i+4) for i in range(4)]+[(4,5,6,7),(3,2,1,0)])
    mesh.materials.append(material(col))
    place(mesh,x,y,z)
    for i in range(4): beam(Vector(pts[i])+Vector((x,y,z)),Vector(pts[i+4])+Vector((x,y,z)),.035,col)
    box(x,y,z+h,w*flat,d*flat,.065,col)

# Model base, paving and the two intersecting streets.
box(0,0,-.52,16,16,1.02,'D3BBA0',.32)
box(0,0,-.1,16.04,16.04,.24,'F7DFC1',.115)
box(0,0,.03,15.99,15.99,.1,'808792',.045)
for x,w in [(-3.05,9.85),(5.97,3.98)]:
    for y,d in [(-5.4,5.14),(3.83,8.26)]:
        box(x,y,.115,w,d,.18,'E8DBBF',.08)
        for a in range(round(w/.54)):
            box(x-w/2+.3+a*.54,y+(1 if y<0 else -1)*(d/2-.12),.207,.51,.22,.025,white)
for y in [-1.68,-1.23]:
    box(0,y,.09,15.98,.067,.03,slate)
for i in range(7):
    for x in [1.32,4.52]: box(x,-2.48+i*.31,.09,.75,.145,.02,white)
    for y in [-3.43,.34]: box(2.04+i*.305,y,.09,.14,.7,.02,white)
for y in [-7.3,-5.7,-4.32,1.4,2.7,4.1,5.5,6.9]:
    box(2.91,y,.09,.06,.65,.02,ivory)
for x in [-7,-5.5,-4,-2.5,-1,.5,5.6,7.1]:
    box(x,-2.32,.09,.82,.055,.02,white)

def window(x,y,z,side=False,w=.39,h=.62):
    pane=lit if random.random()<.58 else glass
    def part(offset,a,b,c,col,dz=0):
        if side: box(x+offset,y,z+dz,b,a,c,col,.008)
        else: box(x,y-offset,z+dz,a,b,c,col,.008)
    part(.02,w+.11,.075,h+.12,white)
    part(.068,w,.04,h,pane)
    part(.094,.028,.03,h,ivory)
    part(.1,w+.17,.16,.065,ivory,-h/2-.05)
    part(.096,w,.02,.026,ivory,h*.18)

def awning(x,y,z,w,col):
    for i in range(9):
        c=white if i%2 else col
        box(x-w/2+(i+.5)*w/9,y-.24,z,w/9+.004,.53,.065,c,.008,(.31,0,0))
        box(x-w/2+(i+.5)*w/9,y-.49,z-.13,w/9,.06,.15,c)

def block(x,y,w,d,n,col,top,shop=None):
    z=.22+n*1.12
    box(x,y,(z+.2)/2,w,d,z-.2,col,.045)
    box(x,y,.36,w+.08,d+.08,.28,plaster)
    for i in range(n):
        base=.2+i*1.12
        if i: box(x,y,base,w+.09,d+.09,.08,ivory)
        for j in range(int(w/.75)):
            window(x-w/2+(j+.5)*w/int(w/.75),y-d/2,base+.56)
        for j in range(int(d/.76)):
            window(x+w/2,y-d/2+(j+.5)*d/int(d/.76),base+.56,True)
    box(x,y-d/2-.08,.7,.5,.13,1,wood)
    box(x,y-d/2-.16,.84,.32,.05,.43,lit)
    if shop: awning(x,y-d/2,1.26,w*.9,shop)
    for dz,ex,c in [(0,.18,white),(.11,.29,top)]:
        box(x,y,z+dz,w+ex,d+ex,.13,c)
    hip(x,y,z+.17,w+.21,d+.21,.76,top)
    box(x-w*.25,y+.24,z+.76,.29,.34,.92,col)
    box(x-w*.25,y+.24,z+1.23,.37,.42,.12,white)
    for offset in [-.24,.24]:
        box(x+w*offset,y-d*.31,z+.46,.43,.48,.42,ivory)
        box(x+w*offset,y-d*.31-.25,z+.46,.26,.045,.26,glass)
        box(x+w*offset,y-d*.31,z+.7,.51,.57,.09,slate)
    if n>2:
        for i in range(1,n):
            zz=.21+1.12*i
            box(x,y-d/2-.22,zz,w*.55,.55,.09,white)
            box(x,y-d/2-.46,zz+.31,w*.55,.045,.055,ink)
            for k in range(8): box(x+w*.55*(k/7-.5),y-d/2-.46,zz+.16,.025,.025,.3,ink)
            box(x+.35,y-d/2-.27,zz+.16,.45,.21,.23,red)
            ball(x+.35,y-d/2-.27,zz+.32,.19,'66823F')

# A neoclassical theatre with a deep portico, gilded pediment and two domed towers.
cx=-2.4
box(cx,4.1,2.14,6.56,4.18,3.9,red,.08)
box(cx,4.1,4.13,6.77,4.35,.22,ivory)
hip(cx,4.1,4.23,6.72,4.35,1.12,slate)
for i in range(6):
    window(.89,2.53+i*.62,1.48,True,.31,.98)
    window(.89,2.53+i*.62,3.12,True,.31,1.12)
for side in [-1,1]:
    xx=cx+side*2.7
    box(xx,2.43,2.42,1.55,1.67,4.45,red)
    for z in [.45,2.06,4.15,4.53]:
        box(xx,2.43,z,1.69,1.79,.16,ivory)
    for dx in [-.66,.66]: box(xx+dx,1.58,2.36,.1,.11,4.12,white)
    for z in [1.28,3.14]:
        window(xx,1.59,z,False,.6,1.18)
        window(xx+.78,2.45,z,True,.58,1.17)
    cyl(xx,2.43,4.78,.74,.34,ivory)
    ball(xx,2.43,4.93,.74,bronze,1.15)
    for i in range(12):
        a=pi*i/6
        beam((xx+.74*cos(a),2.43+.74*sin(a),4.98),(xx+.12*cos(a),2.43+.12*sin(a),5.78),.02,gold)
    cyl(xx,2.43,5.85,.13,.47,gold,.045)
    ball(xx,2.43,6.16,.11,gold)
for i in range(5):
    box(cx,.33+i*.21,.245+i*.08,4.36-i*.06,.25,.12,ivory)
box(cx,1.55,.47,4.15,1.6,.38,ivory)
for i in range(6):
    x=cx-1.77+i*.708
    cyl(x,1.05,2.27,.155,3.25,white,.125)
    for z,r,h in [(.79,.21,.28),(1,.19,.12),(3.72,.19,.17),(3.87,.23,.17)]: cyl(x,1.05,z,r,h,ivory)
for x in [cx-1.3,cx,cx+1.3]:
    box(x,1.96,1.4,.9,.13,1.72,glass)
    box(x,1.84,1.4,.06,.08,1.72,gold)
    window(x,2,3,False,.74,1.02)
box(cx,1.44,4.06,4.47,1.86,.34,ivory)
box(cx,1.44,4.28,4.64,1.94,.145,white)
hip(cx,1.5,4.35,4.56,1.95,.92,'DE9D50',.04)
for sign in [-1,1]:
    box(cx+sign*1.14,1.31,4.81,2.55,2,.15,ivory,.015,(0,sign*.39,0))
for i in range(-5,6):
    box(cx+i*.32,.46,4.39+(5-abs(i))*.052,.21,.15,.15+(5-abs(i))*.104,gold)
ball(cx,.44,4.72,.27,white)
box(cx,1.52,5.35,.27,2.38,.22,gold)
for i in range(18): box(cx-2+i*.235,.5,4.05,.11,.08,.105,gold)
block(-6.8,5.85,1.92,2.9,3,'E6A660',roof)
block(-2.2,6.96,3.9,1.54,4,'EFC08C',roof)
block(5.8,5.94,2.62,3.02,4,'F6C06D',roof,red)
block(5.9,1.94,2.84,2.78,3,'90BBBB',slate,'CD5032')
block(5.85,-5.46,2.72,2.83,2,'E58252',roof,'2D7085')
block(-.25,-5.95,2.76,2.28,2,'FAD279',roof,'417C85')
block(-2.86,-6.02,2.31,2.19,2,'E68D66',slate,red)
# Park, paths, fountain and canopies.
box(-5.95,-5.31,.21,3.83,4.53,.1,'95B464',.05)
cyl(-5.95,-5.31,.302,1.41,.1,'EBD2AC')
cyl(-5.95,-5.31,.42,1.06,.22,white)
cyl(-5.95,-5.31,.55,.94,.08,'50C5D8')
cyl(-5.95,-5.31,.85,.19,.58,ivory,.09)
cyl(-5.95,-5.31,1.15,.42,.17,white,.52)
cyl(-5.95,-5.31,1.26,.46,.07,'83E2EA')
ball(-5.95,-5.31,1.49,.12,'A6ECEB',2.4)
def tree(x,y,s):
    col=random.choice(['598858','598858','84A24B','3E7663','D89B32','90A64C'])
    cyl(x,y,.28,.33*s,.125,'F0E2C7')
    cyl(x,y,.28+.69*s,.094*s,1.42*s,wood,.058*s)
    ball(x,y,.25+1.64*s,.57*s,col,1.46)
    for a in [0,2.1,4.2]: ball(x+.29*s*cos(a),y+.29*s*sin(a),.25+1.33*s,.36*s,col,1.18)
for x,y,s in [(-7.23,.16,1.1),(-6.3,1.1,1.5),(-7.1,2.46,.94),(-4.99,.4,.75),(.1,.32,.81),(1.08,4.21,.85),(1,6.93,1.13),(4.5,7.36,.92),(7.35,4.05,1.16),(7.42,.24,.98),(4.32,.13,.64),(-7.45,-3.56,1.21),(-5.07,-3.46,.8),(-7.44,-5.67,.88),(-7.25,-7.2,.88),(-4.86,-7.25,.58),(-3.39,-3.45,.7),(.94,-3.45,.76),(4.59,-3.15,.83),(7.23,-3.33,1.04),(4.51,-7.35,.86),(-.32,7.43,1.22),(7.39,7.46,1.39)]: tree(x,y,s)
for x,y in [(-4.3,.33),(-.48,.33),(4.43,3.97),(-6.08,-3.26),(-1.65,-3.2),(1.46,-6.4),(4.33,-5.22),(7.34,-.03)]:
    cyl(x,y,1.12,.036,1.89,ink)
    cyl(x,y,.38,.095,.34,ink)
    ball(x,y,2.14,.136,'FFEA92')
    cyl(x,y,2.3,.18,.13,slate,.054)
    if night:light('Lantern','POINT',(x,y,1.89),28,(1,.46,.15),.45)
# Yellow tram and pantograph.
x,y=.04,-1.46
box(x,y,.36,4.44,.89,.45,'F48717',.08)
box(x,y,.93,4.45,.92,.89,'FFBE22',.105)
box(x,y,1.43,4.42,.89,.13,ivory,.065)
box(x,y,1.54,2.36,.67,.15,steel,.05)
box(x,y-.455,.62,4.32,.03,.072,ivory)
for i in range(10):
    xx=x-1.91+.424*i
    box(xx,y-.464,1.03,.37,.025,.46,glass,.012)
    if i in (0,1,7,8): box(xx,y-.465,.554,.37,.028,.46,slate)
for dx in [-2.22,2.22]: box(x+dx,y,1,.028,.74,.49,glass)
for dy in [-.29,.29]: ball(x+2.22,y+dy,.56,.07,'FFEA92')
for dx in [-1.56,-1.23,1.23,1.56]:
    beam((x+dx,y-.43,.26),(x+dx,y+.43,.26),.18,ink)
for dx in [-1,1]:
    beam((x,y,1.55),(x+.41*dx,y,1.91),.028,slate)
    beam((x,y,2.24),(x+.41*dx,y,1.91),.028,slate)
box(x,y,2.25,.1,.71,.05,ink)
for x,y,c in [(3.38,-5.59,'E94935'),(2.46,3.66,'68A9BD'),(3.38,6.44,'FFF1CD')]:
    box(x,y,.33,.68,1.37,.37,c,.14)
    box(x,y,.56,.59,.78,.28,glass,.11)
    box(x,y,.71,.55,.72,.07,c,.035)
    for sign in [-1,1]:
        for off in [-.43,.43]:beam((x+sign*.24,y+off,.23),(x+sign*.36,y+off,.23),.144,ink)
for x,y in [(-5,.78),(-.88,-3.18),(-.67,-3.29),(4.43,.57),(5.47,-3.39),(-4.63,-5.8),(-4.21,.12),(1.46,-4.9),(7.46,.98)]:
    for dx in [-.041,.041]:cyl(x+dx,y,.33,.033,.24,ink)
    cyl(x,y,.55,.089,.235,random.choice([red,'F19C20',white,slate]),.072)
    ball(x,y,.746,.079,'E0A775')
    ball(x,y,.799,.076,wood,.72)
if night:
    for x,y,z in [(cx,.14,2.8),(-5.98,-5.24,2.32),(5,-4,1.3),(2,2,3),(5.5,4,3),(-1,-5,2)]:
        light('Accent','POINT',(x,y,z),64,(1,.47,.18),.58)
# Street cafe, trees, bollards and tram wires
for x,y in [(1.38,6.12),(-6.77,3.8),(6.51,-3.3),(-5.84,7.3)]:
    tree(x,y,1.12)
for x,y in [(-2.87,-4.01),(-.83,-4.06),(6.63,-.03)]:
    cyl(x,y,.76,.032,1.1,wood)
    cyl(x,y,.73,.265,.07,wood)
    cyl(x,y,1.35,.49,.28,'FFC144',.06)
    ball(x,y,1.52,.045,gold)
    for dx in [-.35,.35]:
        cyl(x+dx,y,.39,.026,.38,slate)
        cyl(x+dx,y,.56,.14,.08,white)
for x in [-5.55,4.24]:
    for y in [-.15,-3]:
        cyl(x,y,1.42,.034,2.52,slate)
        ball(x,y,2.7,.06,slate)
    beam((x,-.15,2.62),(x,-3,2.62),.015,slate)
    beam((x,-1.46,2.62),(x,-1.46,2.25),.025,slate)
beam((-7.9,-1.46,2.25),(7.9,-1.46,2.25),.014,slate)
for x,y in [(-6.32,-6.84),(-3.39,.052),(-1.6,.052),(5.27,-3.24),(4.59,6.61),(6.67,3.7)]:
    box(x,y,.32,.94,.33,.23,plaster)
    for j in range(5):
        ball(x+.17*j-.34,y,.5,.15,'618042')
        ball(x+.16*j-.32,y-.065,.63,.07,random.choice(['E24219','F9BA33','EB6942']))
for y in [-2.79,-.32]:
    for x in [-7.3,-4.3,-3.7,-2.65,-1.08,-.46,.32,5.15,5.81,6.49,7.23]:
        cyl(x,y,.38,.045,.36,slate)
        cyl(x,y,.54,.049,.048,gold)
assert len(scene.objects)>1000 and camera.type=='ORTHO'
bpy.ops.render.render(write_still=True)
