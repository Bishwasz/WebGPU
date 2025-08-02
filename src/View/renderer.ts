import { mat4 } from "gl-matrix";
import {shader} from "./shaders/shaders.ts";
import { TriangleMesh } from "./triangleMesh.ts";
import { QuadMesh } from "./quad_mesh.ts";

import { Material } from "./material.ts";
import { object_types } from "../Model/definition.ts"
import type { RenderData } from "../Model/definition.ts"
import { ObjMesh } from "./obj_mesh.ts";
export class Renderer {

    canvas: HTMLCanvasElement;

    // Device/Context objects
    adapter: GPUAdapter;
    device: GPUDevice;
    context: GPUCanvasContext;
    format : GPUTextureFormat;

    // Pipeline objects
    uniformBuffer:GPUBuffer;

    pipeline: GPURenderPipeline;
    frameGroupLayout:GPUBindGroupLayout;
    materialGroupLayout:GPUBindGroupLayout;
    frameBindGroup:GPUBindGroup;


    depthStencilState: GPUDepthStencilState;
    depthStencilBuffer: GPUTexture;
    depthStencilView: GPUTextureView;
    depthStencilAttachment: GPURenderPassDepthStencilAttachment;



    // Assets
    triangleMesh: TriangleMesh;
    quadMesh:TriangleMesh;
    statueMesh: ObjMesh;
    triangleMaterial : Material;
    quadMaterial : Material;

    objectBuffer: GPUBuffer;
    // t:number;


    constructor(canvas: HTMLCanvasElement){
        this.canvas = canvas;
        this.t=0.0;
    }

   async Initialize() {

        await this.setupDevice();
        await this.makeBindGroupLayouts();

        await this.createAssets();
        await this.makeDepthBufferResources();

        await this.makePipeline();
        await this.makeBindGroup();
    
        // this.render();
    }

    async setupDevice() {

        //adapter: wrapper around (physical) GPU.
        //Describes features and limits
        this.adapter = <GPUAdapter> await navigator.gpu?.requestAdapter();
        //device: wrapper around GPU functionality
        //Function calls are made through the device
        this.device = <GPUDevice> await this.adapter?.requestDevice();
        //context: similar to vulkan instance (or OpenGL context)
        this.context = <GPUCanvasContext> this.canvas.getContext("webgpu");
        this.format = "bgra8unorm";
        this.context.configure({
            device: this.device,
            format: this.format,
            alphaMode: "opaque"
        });

    }

    async makeDepthBufferResources() {

        this.depthStencilState = {
            format: "depth24plus-stencil8",
            depthWriteEnabled: true,
            depthCompare: "less-equal",
        };

        const size: GPUExtent3D = {
            width: this.canvas.width,
            height: this.canvas.height,
            depthOrArrayLayers: 1
        };
        const depthBufferDescriptor: GPUTextureDescriptor = {
            size: size,
            format: "depth24plus-stencil8",
            usage: GPUTextureUsage.RENDER_ATTACHMENT,
        }
        this.depthStencilBuffer = this.device.createTexture(depthBufferDescriptor);

        const viewDescriptor: GPUTextureViewDescriptor = {
            format: "depth24plus-stencil8",
            dimension: "2d",
            aspect: "all"
        };
        this.depthStencilView = this.depthStencilBuffer.createView(viewDescriptor);
        
        this.depthStencilAttachment = {
            view: this.depthStencilView,
            depthClearValue: 1.0,
            depthLoadOp: "clear",
            depthStoreOp: "store",

            stencilLoadOp: "clear",
            stencilStoreOp: "discard"
        };

    }
    async makeBindGroupLayouts(){
            this.frameGroupLayout = this.device.createBindGroupLayout({
            entries: [
                {
                    binding:0,
                    visibility: GPUShaderStage.VERTEX,
                    buffer:{}
                },
                {
                    binding:1,
                    visibility: GPUShaderStage.VERTEX,
                    buffer:{
                        type: "read-only-storage",
                        hasDynamicOffset:false
                    }
                }
            ],
        });
          this.materialGroupLayout = this.device.createBindGroupLayout({
            entries: [
                {
                    binding:0,
                    visibility: GPUShaderStage.FRAGMENT,
                    texture:{}
                },
                {
                    binding:1,
                    visibility: GPUShaderStage.FRAGMENT,
                    sampler:{}
                }
            ]
        });

    }
    async makeBindGroup() {
        this.frameBindGroup = this.device.createBindGroup({
                    layout: this.frameGroupLayout,
                    entries: [
                        {
                            binding: 0,
                            resource: {
                                buffer: this.uniformBuffer
                            }
                        },
                        {
                            binding: 1,
                            resource: {
                                buffer: this.objectBuffer,
                            }
                        }
                    ]
                });
    }

async makePipeline() {

              const pipelineLayout = this.device.createPipelineLayout({
            bindGroupLayouts: [this.frameGroupLayout, this.materialGroupLayout]
        });
    
        this.pipeline = this.device.createRenderPipeline({
            vertex : {
                module : this.device.createShaderModule({
                    code : shader
                }),
                entryPoint : "vs_main",
                buffers: [this.triangleMesh.bufferLayout,]
            },
    
            fragment : {
                module : this.device.createShaderModule({
                    code : shader
                }),
                entryPoint : "fs_main",
                targets : [{
                    format : this.format
                }]
            },
    
            primitive : {
                topology : "triangle-list"
            },
    
            layout: pipelineLayout,
            depthStencil: this.depthStencilState,
        });

    }

   async createAssets() {
        this.triangleMesh = new TriangleMesh(this.device);
        this.quadMesh = new QuadMesh(this.device);
        this.statueMesh= new ObjMesh();
        await this.statueMesh.initialize(this.device, "./statue.obj");

        this.triangleMaterial = new Material();
        this.quadMaterial = new Material();

        this.uniformBuffer = this.device.createBuffer({
            size: 64 * 2,
            usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
        });

        const modelBufferDescriptor: GPUBufferDescriptor = {
            size: 64*1024,
            usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
        };
        this.objectBuffer = this.device.createBuffer(modelBufferDescriptor);
        await this.triangleMaterial.initialize(this.device, "myPic.jpg", this.materialGroupLayout);
        await this.quadMaterial.initialize(this.device, "grid.jpg", this.materialGroupLayout);

    }

    async render(renderables: RenderData) {
        if (!this.device || !this.pipeline){
            return ;
        }

        const projection=mat4.create();
        mat4.perspective(projection, Math.PI/4,800/600, 0.1, 11 );
        const view= renderables.view_transform;


        // const model= mat4.create();
        // mat4.rotate(model, model, this.t, [0,0,1])

        // this.device.queue.writeBuffer(this.uniformBuffer,0,<ArrayBuffer> model);
        // console.log(triangles.length)
        this.device.queue.writeBuffer(this.objectBuffer,0,renderables.model_tranforms,0, renderables.model_tranforms.length );
        this.device.queue.writeBuffer(this.uniformBuffer,0,<ArrayBuffer> view);
        this.device.queue.writeBuffer(this.uniformBuffer,64,<ArrayBuffer> projection);


        //command encoder: records draw commands for submission
        const commandEncoder : GPUCommandEncoder = this.device.createCommandEncoder();
        //texture view: image view to the color buffer in this case
        const textureView : GPUTextureView = this.context.getCurrentTexture().createView();
        //renderpass: holds draw commands, allocated from command encoder
        const renderpass : GPURenderPassEncoder = commandEncoder.beginRenderPass({
            colorAttachments: [{
                view: textureView,
                clearValue: {r: 0.5, g: 0.0, b: 0.25, a: 1.0},
                loadOp: "clear",
                storeOp: "store"
            }],
            depthStencilAttachment:this.depthStencilAttachment
        });
         renderpass.setPipeline(this.pipeline);
         renderpass.setBindGroup(0, this.frameBindGroup);

        var object_drawn: number=0;
        // triangles 

        renderpass.setVertexBuffer(0, this.triangleMesh.buffer);
        renderpass.setBindGroup(1, this.triangleMaterial.bindGroup);
        renderpass.draw(3, renderables.object_counts[object_types.TRIANGLE], 0, object_drawn);
        object_drawn+= renderables.object_counts[object_types.TRIANGLE];

        renderpass.setVertexBuffer(0, this.quadMesh.buffer);
        renderpass.setBindGroup(1, this.quadMaterial.bindGroup);
        renderpass.draw(6, renderables.object_counts[object_types.QUAD], 0, object_drawn);
        object_drawn+= renderables.object_counts[object_types.QUAD];

        renderpass.setVertexBuffer(0, this.statueMesh.buffer);
        renderpass.setBindGroup(1, this.triangleMaterial.bindGroup);
        renderpass.draw(this.statueMesh.vertexCount, 1, 0, object_drawn);
        object_drawn+= 1;


        // renderpass.setBindGroup(0, this.bindGroup);
        // renderpass.draw(3, 1, 0, 0);
        renderpass.end();
    
        this.device.queue.submit([commandEncoder.finish()]);
        // requestAnimationFrame(this.render);

    }
}