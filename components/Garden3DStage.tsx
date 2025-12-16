import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const Garden3DStage: React.FC = () => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(false);
  const [modelCount, setModelCount] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  
  // Refs to access scene objects across renders without re-initializing
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const dirLightRef = useRef<THREE.DirectionalLight | null>(null);

  // Selection & Material State
  const [selectedMesh, setSelectedMesh] = useState<THREE.Mesh | null>(null);
  const [materialColor, setMaterialColor] = useState('#ffffff');

  // Light Configuration State
  const [lightConfig, setLightConfig] = useState({
      intensity: 1.2,
      color: '#ffffff',
      x: 20,
      y: 30,
      z: 10
  });

  // Helper to create procedural grass texture
  const createGrassTexture = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (!ctx) return new THREE.CanvasTexture(canvas);

    // Base Green
    ctx.fillStyle = '#3b6e26'; 
    ctx.fillRect(0, 0, 512, 512);

    // Add noise for texture
    for (let i = 0; i < 80000; i++) {
        const x = Math.random() * 512;
        const y = Math.random() * 512;
        
        // Variation
        const hue = 80 + Math.random() * 40; // 80-120 (Yellow-Green range)
        const sat = 40 + Math.random() * 40;
        const light = 20 + Math.random() * 40;
        
        ctx.fillStyle = `hsl(${hue}, ${sat}%, ${light}%)`;
        ctx.fillRect(x, y, 2, 2);
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    return texture;
  };

  useEffect(() => {
    if (!mountRef.current) return;

    // --- INIT SCENE ---
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#e6f7ff'); // Light sky blue
    scene.fog = new THREE.Fog('#e6f7ff', 10, 50);
    sceneRef.current = scene;

    // --- CAMERA ---
    const width = mountRef.current.clientWidth;
    const height = mountRef.current.clientHeight;
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
    camera.position.set(5, 5, 10);
    cameraRef.current = camera;

    // --- RENDERER ---
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    mountRef.current.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // --- CONTROLS ---
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.maxPolarAngle = Math.PI / 2 - 0.05; // Prevent going below ground
    controlsRef.current = controls;

    // --- LIGHTS ---
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 1.2);
    dirLight.position.set(20, 30, 10);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    dirLight.shadow.camera.near = 0.5;
    dirLight.shadow.camera.far = 100;
    dirLight.shadow.camera.left = -50;
    dirLight.shadow.camera.right = 50;
    dirLight.shadow.camera.top = 50;
    dirLight.shadow.camera.bottom = -50;
    scene.add(dirLight);
    dirLightRef.current = dirLight;

    // --- GROUND WITH TEXTURE ---
    const grassTexture = createGrassTexture();
    grassTexture.repeat.set(20, 20); // Repeat across the 100x100 plane
    grassTexture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    grassTexture.colorSpace = THREE.SRGBColorSpace;

    const planeGeometry = new THREE.PlaneGeometry(100, 100);
    const planeMaterial = new THREE.MeshStandardMaterial({ 
        map: grassTexture,
        roughness: 1.0,
        metalness: 0.0
    });
    const plane = new THREE.Mesh(planeGeometry, planeMaterial);
    plane.rotation.x = -Math.PI / 2;
    plane.receiveShadow = true;
    plane.name = "GroundPlane";
    scene.add(plane);

    // Grid helper - Make it subtle on top of grass
    const gridHelper = new THREE.GridHelper(100, 100, 0xffffff, 0xffffff);
    gridHelper.position.y = 0.01; // Slightly above ground to prevent z-fighting
    gridHelper.material.opacity = 0.15;
    gridHelper.material.transparent = true;
    scene.add(gridHelper);

    // --- ANIMATION LOOP ---
    const animate = () => {
      requestAnimationFrame(animate);
      if (controls) controls.update();
      if (renderer && scene && camera) {
        renderer.render(scene, camera);
      }
    };
    animate();

    // --- RESIZE HANDLER ---
    const handleResize = () => {
      if (!mountRef.current || !camera || !renderer) return;
      const w = mountRef.current.clientWidth;
      const h = mountRef.current.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      if (mountRef.current && renderer.domElement) {
        mountRef.current.removeChild(renderer.domElement);
      }
      renderer.dispose();
    };
  }, []);

  // Update Light Effect
  useEffect(() => {
    if (dirLightRef.current) {
        dirLightRef.current.intensity = lightConfig.intensity;
        dirLightRef.current.color.set(lightConfig.color);
        dirLightRef.current.position.set(lightConfig.x, lightConfig.y, lightConfig.z);
    }
  }, [lightConfig]);

  // Handle Selection Visual (Box Helper)
  useEffect(() => {
    if (!sceneRef.current) return;
    const existingHelper = sceneRef.current.getObjectByName("SelectionHelper");
    if (existingHelper) sceneRef.current.remove(existingHelper);

    if (selectedMesh) {
        const helper = new THREE.BoxHelper(selectedMesh, 0xffff00);
        helper.name = "SelectionHelper";
        sceneRef.current.add(helper);
    }
  }, [selectedMesh]);

  const handleCanvasClick = (event: React.MouseEvent) => {
      if (!mountRef.current || !sceneRef.current || !cameraRef.current) return;

      // Check if user is dragging controls (simple heuristic could be added, but simple click works for now)
      
      const rect = mountRef.current.getBoundingClientRect();
      const x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      const y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(new THREE.Vector2(x, y), cameraRef.current);
      
      // Intersect visible objects
      const intersects = raycaster.intersectObjects(sceneRef.current.children, true);
      
      // Find the first mesh
      const hit = intersects.find(i => {
          return i.object instanceof THREE.Mesh && i.object.name !== "SelectionHelper";
      });

      if (hit) {
          const mesh = hit.object as THREE.Mesh;
          setSelectedMesh(mesh);
          
          // Initialize UI color from mesh
          const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
          if (mat && 'color' in mat) {
              setMaterialColor('#' + (mat as any).color.getHexString());
          }
      } else {
          setSelectedMesh(null);
      }
  };

  const handleMaterialColorChange = (color: string) => {
      setMaterialColor(color);
      if (selectedMesh) {
          const mat = Array.isArray(selectedMesh.material) ? selectedMesh.material[0] : selectedMesh.material;
          if (mat && 'color' in mat) {
              (mat as any).color.set(color);
          }
      }
  };

  const handleTextureUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file || !selectedMesh) return;
      
      const url = URL.createObjectURL(file);
      const loader = new THREE.TextureLoader();
      loader.load(url, (texture) => {
         texture.colorSpace = THREE.SRGBColorSpace;
         texture.wrapS = THREE.RepeatWrapping;
         texture.wrapT = THREE.RepeatWrapping;

         const mat = Array.isArray(selectedMesh.material) ? selectedMesh.material[0] : selectedMesh.material;
         if (mat) {
             (mat as any).map = texture;
             (mat as any).needsUpdate = true;
         }
      });
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMessage(null);
    const file = event.target.files?.[0];
    if (!file) return;

    setLoading(true);
    const url = URL.createObjectURL(file);
    const ext = file.name.split('.').pop()?.toLowerCase();

    const onLoad = (object: THREE.Object3D) => {
        if (!sceneRef.current) return;
        
        // Normalize size
        const box = new THREE.Box3().setFromObject(object);
        const size = box.getSize(new THREE.Vector3());
        const maxDim = Math.max(size.x, size.y, size.z);
        const scale = 2 / maxDim; // Scale to approx 2 units
        object.scale.setScalar(scale);

        // Center bottom to origin
        box.setFromObject(object); // re-calc after scale
        const center = box.getCenter(new THREE.Vector3());
        object.position.sub(center); // Move to 0,0,0
        object.position.y += (box.max.y - box.min.y) / 2; // Move bottom to floor

        object.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
            }
        });

        // Add a random offset if multiple models
        if (modelCount > 0) {
            object.position.x += (Math.random() - 0.5) * 5;
            object.position.z += (Math.random() - 0.5) * 5;
        }

        sceneRef.current.add(object);
        setModelCount(prev => prev + 1);
        setLoading(false);
        URL.revokeObjectURL(url);
    };

    const onError = (e: any) => {
        console.error("Error loading model", e);
        const msg = e instanceof Error ? e.message : "Formato inválido o archivo corrupto.";
        setErrorMessage(`Error cargando '${file.name}': ${msg}`);
        setLoading(false);
    };

    try {
        if (ext === 'obj') {
            new OBJLoader().load(url, onLoad, undefined, onError);
        } else if (ext === 'fbx') {
            new FBXLoader().load(url, onLoad, undefined, onError);
        } else if (ext === 'glb' || ext === 'gltf') {
            new GLTFLoader().load(url, (gltf) => onLoad(gltf.scene), undefined, onError);
        } else {
            setErrorMessage(`Formato no soportado (.${ext}). Usa .obj, .fbx, o .glb/.gltf`);
            setLoading(false);
        }
    } catch (err: any) {
        onError(err);
    }
  };

  const clearScene = () => {
      if (!sceneRef.current) return;
      // Filter out non-ground objects
      sceneRef.current.children = sceneRef.current.children.filter(child => {
          const keep = child instanceof THREE.Light || 
                       child instanceof THREE.GridHelper || 
                       child.name === "SelectionHelper" || // Keep helper if exists, or let it be removed.
                       (child instanceof THREE.Mesh && child.name === "GroundPlane");
          return keep;
      });
      setSelectedMesh(null);
      setModelCount(0);
  };

  return (
    <div className="h-full flex flex-col relative overflow-hidden bg-slate-100">
      <div className="absolute top-4 left-4 z-10 flex flex-col gap-4 max-h-[90%] overflow-y-auto no-scrollbar">
        {/* Import Panel */}
        <div className="bg-white/90 p-4 rounded-xl shadow-lg backdrop-blur-sm border border-emerald-100 max-w-xs">
            <h3 className="font-serif font-bold text-emerald-900 text-lg mb-2">
                <i className="fas fa-cube mr-2"></i>Entorno 3D
            </h3>
            <p className="text-xs text-gray-600 mb-4">
                Importa tus activos 3D (bancos, fuentes, plantas) para visualizarlos.
                Clic en objeto para editar.
            </p>
            
            {errorMessage && (
                <div className="bg-red-50 border border-red-200 text-red-700 p-3 rounded-lg text-xs mb-3 flex justify-between items-start animate-fade-in">
                    <span className="flex-1 mr-2">{errorMessage}</span>
                    <button onClick={() => setErrorMessage(null)} className="text-red-400 hover:text-red-600">
                        <i className="fas fa-times"></i>
                    </button>
                </div>
            )}

            <label className={`block w-full cursor-pointer bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2 px-4 rounded-lg text-center transition mb-2 ${loading ? 'opacity-50 cursor-not-allowed' : ''}`}>
                <i className={`fas ${loading ? 'fa-spinner fa-spin' : 'fa-upload'} mr-2`}></i> {loading ? 'Cargando...' : 'Importar Modelo'}
                <input 
                    type="file" 
                    className="hidden" 
                    accept=".obj,.fbx,.glb,.gltf"
                    onChange={handleFileUpload}
                    disabled={loading}
                />
            </label>

            {modelCount > 0 && (
                <button 
                    onClick={clearScene}
                    className="w-full bg-red-100 hover:bg-red-200 text-red-700 font-bold py-2 px-4 rounded-lg transition text-xs"
                >
                    Limpiar Escena
                </button>
            )}
        </div>

        {/* Material Editor Panel - Only visible when mesh is selected */}
        {selectedMesh && (
            <div className="bg-white/90 p-4 rounded-xl shadow-lg backdrop-blur-sm border border-emerald-100 max-w-xs animate-fade-in">
                <div className="flex justify-between items-center mb-3">
                    <h3 className="font-serif font-bold text-emerald-900 text-sm">
                        <i className="fas fa-palette mr-2"></i>Editor de Materiales
                    </h3>
                    <button onClick={() => setSelectedMesh(null)} className="text-gray-400 hover:text-gray-600">
                        <i className="fas fa-times"></i>
                    </button>
                </div>
                
                <div className="space-y-3 text-xs text-gray-700">
                    <div className="flex items-center justify-between">
                         <label>Color</label>
                         <input 
                            type="color" 
                            value={materialColor}
                            onChange={(e) => handleMaterialColorChange(e.target.value)}
                            className="h-6 w-8 border border-gray-300 rounded cursor-pointer"
                         />
                    </div>
                    <div>
                        <label className="block mb-1">Mapa de Textura</label>
                        <input 
                            type="file" 
                            accept="image/*"
                            onChange={handleTextureUpload}
                            className="w-full text-xs text-gray-500 file:mr-2 file:py-1 file:px-2 file:rounded-full file:border-0 file:text-xs file:font-semibold file:bg-emerald-50 file:text-emerald-700 hover:file:bg-emerald-100"
                        />
                    </div>
                    <div className="text-[10px] text-gray-400 italic">
                        Editando: {selectedMesh.name || "Objeto Sin Nombre"}
                    </div>
                </div>
            </div>
        )}

        {/* Lighting Controls */}
        <div className="bg-white/90 p-4 rounded-xl shadow-lg backdrop-blur-sm border border-emerald-100 max-w-xs">
            <h3 className="font-serif font-bold text-emerald-900 text-sm mb-3">
                <i className="fas fa-sun mr-2"></i>Iluminación
            </h3>
            <div className="space-y-3 text-xs text-gray-700">
                <div className="flex items-center justify-between">
                    <label>Intensidad</label>
                    <input 
                        type="range" min="0" max="3" step="0.1" 
                        value={lightConfig.intensity}
                        onChange={e => setLightConfig({...lightConfig, intensity: parseFloat(e.target.value)})}
                        className="w-24 accent-emerald-600"
                    />
                </div>
                <div className="flex items-center justify-between">
                    <label>Color</label>
                    <input 
                        type="color" 
                        value={lightConfig.color}
                        onChange={e => setLightConfig({...lightConfig, color: e.target.value})}
                        className="h-6 w-8 border border-gray-300 rounded cursor-pointer"
                    />
                </div>
                <div className="flex items-center justify-between">
                    <label>Dir X</label>
                    <input 
                        type="range" min="-50" max="50"
                        value={lightConfig.x}
                        onChange={e => setLightConfig({...lightConfig, x: parseFloat(e.target.value)})}
                        className="w-24 accent-emerald-600"
                    />
                </div>
                <div className="flex items-center justify-between">
                    <label>Dir Y</label>
                    <input 
                        type="range" min="0" max="100"
                        value={lightConfig.y}
                        onChange={e => setLightConfig({...lightConfig, y: parseFloat(e.target.value)})}
                        className="w-24 accent-emerald-600"
                    />
                </div>
                <div className="flex items-center justify-between">
                    <label>Dir Z</label>
                    <input 
                        type="range" min="-50" max="50"
                        value={lightConfig.z}
                        onChange={e => setLightConfig({...lightConfig, z: parseFloat(e.target.value)})}
                        className="w-24 accent-emerald-600"
                    />
                </div>
            </div>
        </div>
      </div>
      
      <div className="absolute bottom-4 left-4 z-0 pointer-events-none">
          <div className="bg-white/80 p-2 rounded-lg text-xs text-gray-500 shadow backdrop-blur-sm pointer-events-auto">
            <i className="fas fa-mouse mr-1"></i> Clic Izq: Rotar <br/>
            <i className="fas fa-hand-paper mr-1"></i> Clic Der: Desplazar <br/>
            <i className="fas fa-search mr-1"></i> Rueda: Zoom
          </div>
      </div>

      <div 
        ref={mountRef} 
        className="w-full h-full cursor-crosshair" 
        onClick={handleCanvasClick}
      />
    </div>
  );
};

export default Garden3DStage;