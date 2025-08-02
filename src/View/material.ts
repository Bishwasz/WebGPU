export class Material {
    texture: GPUTexture
    view: GPUTextureView
    sampler: GPUSampler

    bindGroup: GPUBindGroup;

    async initialize(device: GPUDevice, url: string, bindGroupLayout:GPUBindGroupLayout) {
        const response: Response = await fetch(url);
        const blob: Blob = await response.blob(); // Fixed: blob -> Blob
        const imageData: ImageBitmap = await createImageBitmap(blob); // Fixed: ImnageBitmap -> ImageBitmap
        await this.loadImageBitmap(device, imageData); // Fixed: loadImageBitmao -> loadImageBitmap
        
        const viewDescriptor: GPUTextureViewDescriptor = {
            format: "rgba8unorm",
            dimension: "2d", // Fixed: dimenson -> dimension
            aspect: "all",
            baseMipLevel: 0,
            mipLevelCount: 1,
            baseArrayLayer: 0,
            arrayLayerCount: 1
        }
        this.view = this.texture.createView(viewDescriptor);
        
        const samplerDescriptor: GPUSamplerDescriptor = {
            addressModeU: "clamp-to-edge",
            addressModeV: "repeat", // Fixed: adressModeV -> addressModeV  
            magFilter: "linear",
            minFilter: "nearest",
            mipmapFilter: "nearest", // Fixed: minmapFilter -> mipmapFilter
            maxAnisotropy: 1
        };
        this.sampler = device.createSampler(samplerDescriptor);

        this.bindGroup = device.createBindGroup({
            layout: bindGroupLayout,
            entries: [
       {
                    binding:0,
                    resource:this.view,
                },{
                    binding:1,
                    resource: this.sampler
                }
            ]
        });

    }

    async loadImageBitmap(device: GPUDevice, imageData: ImageBitmap) { // Fixed method name
        const textureDescriptor: GPUTextureDescriptor = {
            size: {
                width: imageData.width,
                height: imageData.height
            },
            format: "rgba8unorm",
            usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT // Fixed: GPUTexture.COPY_DST -> GPUTextureUsage.COPY_DST
        }
        this.texture = device.createTexture(textureDescriptor);
        device.queue.copyExternalImageToTexture(
            { source: imageData }, 
            { texture: this.texture }, 
            textureDescriptor.size
        );
    }
}