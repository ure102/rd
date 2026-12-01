// Configurá la URL pública del Worker de Cloudflare. La API key de ImgBB NUNCA va en este archivo.
const IMGBB_WORKER_URL = 'https://reddigital.sinsentidoxx3.workers.dev';
export async function uploadImage(file){
 if(!file) return '';
 if(!IMGBB_WORKER_URL.startsWith('https://')) throw new Error('Falta configurar la URL del proxy ImgBB en assets/js/upload-client.js.');
 if(!file.type.startsWith('image/')) throw new Error('El archivo debe ser una imagen.');
 if(file.size>8*1024*1024) throw new Error('La imagen no puede superar 8 MB.');
 const body=new FormData();body.append('image',file);
 const response=await fetch(IMGBB_WORKER_URL,{method:'POST',body});
 const result=await response.json().catch(()=>({}));
 if(!response.ok||!result.url) throw new Error(result.error||'No se pudo subir la imagen a ImgBB.');
 return result.url;
}
