// 3D-Ansicht eines Grundstücks mit three.js. Materialien wie im Spiel (scripts/welt2/codex_gebaeude.gd):
// leuchtende Stoffe nach Namen, Metall glänzt, "Lack" bekommt die Farbe des Bewohners.
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/three-0.160.0/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from '../vendor/three-0.160.0/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from '../vendor/three-0.160.0/examples/jsm/environments/RoomEnvironment.js';
import { mergeGeometries } from '../vendor/three-0.160.0/examples/jsm/utils/BufferGeometryUtils.js';
import { GRUND } from './konfig.js';

// Selbst leuchtende Stoffe und ihr Anteil an der vollen Leuchtstärke (wie im Spiel)
const LEUCHTEN = { Leuchte: 1.0, Leuchtlinie: 0.8, Fenster: 0.55, Frucht_Schnitt: 0.6, Lichtrippe: 0.9, Flutlicht: 1.2,
  Uhr_Zifferblatt: 0.35, Pilz_Leuchte: 0.6, Herz_Leuchte: 0.5, Signal_Leuchte: 1.1, Schild_Glut: 1.0, Lichtstein: 0.35,
  Eis_Leuchte: 0.45, Orgel_Licht: 1.0, Kern_Glut: 1.25, Kristall_Hell: 0.4 };
// Metall: [metalness, roughness]
const METALL = { Metall: [0.55, 0.4], Metall_Gold: [0.65, 0.32], Spule_Kupfer: [0.6, 0.35] };
// Leuchtstärke bei Tag und Nacht (im Spiel 0,9 und 2,4 mit Glühen; hier ohne Glühen etwas niedriger)
const LEUCHT_TAG = 0.55;
const LEUCHT_NACHT = 1.9;

const stoffname = (n) => String(n || '').split('.')[0];
const MOBIL = matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 700;

export class Ansicht {
  constructor(huelle) {
    this.huelle = huelle;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, MOBIL ? 1.75 : 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    huelle.appendChild(this.renderer.domElement);

    this.szene = new THREE.Scene();
    this.kamera = new THREE.PerspectiveCamera(40, 1, 0.5, 2000);
    this.steuerung = new OrbitControls(this.kamera, this.renderer.domElement);
    Object.assign(this.steuerung, { enableDamping: true, dampingFactor: 0.09, enablePan: false, rotateSpeed: 0.7, zoomSpeed: 0.9 });
    this.steuerung.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    this.steuerung.addEventListener('change', () => this.neuZeichnen());

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.szene.environment = pmrem.fromScene(new RoomEnvironment(this.renderer), 0.04).texture;
    pmrem.dispose();

    this.loader = new GLTFLoader();
    this.vorlagen = new Map();   // url -> Promise<Object3D> (jede Datei nur einmal laden)
    this.stoffe = new Map();     // Stoffname -> gemeinsames Material
    this.inhalt = new THREE.Group();
    this.szene.add(this.inhalt);

    this.#licht();
    this.#boden();
    this.nacht = false;
    this.setNacht(false);

    this.zeichnen = true;
    new ResizeObserver(() => this.#groesse()).observe(huelle);
    this.#groesse();
    const schleife = () => {
      requestAnimationFrame(schleife);
      if (document.hidden) return;
      this.#polGrenze();
      const bewegt = this.steuerung.update();
      if (this.#flug()) this.zeichnen = true;
      if (bewegt || this.zeichnen) {
        this.renderer.render(this.szene, this.kamera);
        this.zeichnen = false;
      }
    };
    schleife();
  }

  neuZeichnen() { this.zeichnen = true; }

  #groesse() {
    const w = this.huelle.clientWidth || 1;
    const h = this.huelle.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.kamera.aspect = w / h;
    this.kamera.updateProjectionMatrix();
    if (this.rahmen) this.#grenzen();
    this.neuZeichnen();
  }

  #licht() {
    this.himmel = new THREE.HemisphereLight(0xdfe9ff, 0x4a5a3a, 1.0);
    this.sonne = new THREE.DirectionalLight(0xfff1dc, 2.2);
    this.sonne.castShadow = true;
    this.sonne.shadow.mapSize.set(MOBIL ? 1024 : 2048, MOBIL ? 1024 : 2048);
    this.sonne.shadow.bias = -0.0004;
    this.sonne.shadow.normalBias = 0.03;
    this.szene.add(this.himmel, this.sonne, this.sonne.target);
  }

  #boden() {
    const [x0, x1, y0, y1] = GRUND.bereich;   // Blender: y0 = Straße vorn
    const z0 = -y1;
    const z1 = -y0;
    const flaeche = (w, d, farbe, x, y, z, rau = 0.95) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ color: farbe, roughness: rau }));
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, y, z);
      m.receiveShadow = true;
      this.szene.add(m);
      this.bodenStoffe.push(m.material);
      return m;
    };
    this.bodenStoffe = [];
    // Umgebung: Nachbarrasen, Gehweg und Straße vor dem Grundstück
    this.umgebung = flaeche(6000, 6000, 0x46603f, 0, -0.06, 0);
    flaeche(x1 - x0, z1 - z0, 0x5e9c4e, (x0 + x1) / 2, 0, (z0 + z1) / 2);
    const [wx0, wx1, wy0, wy1] = GRUND.weg;
    flaeche(wx1 - wx0, wy1 - wy0, 0xd9cdb8, 0, 0.012, -(wy0 + wy1) / 2, 0.9);
    flaeche(6000, 2.4, 0xcfc6b4, 0, 0.006, z1 + 1.2, 0.9);          // Gehweg
    this.strasse = flaeche(6000, 9, 0x2c3140, 0, 0.004, z1 + 2.4 + 4.5, 0.85);
    const linie = flaeche(2.2, 0.16, 0xe9dfc4, 0, 0.008, z1 + 2.4 + 4.5);
    linie.material.emissive = new THREE.Color(0x000000);
    this.mittellinie = linie;
    // Sterne für die Nacht
    const n = 500;
    const pos = new Float32Array(n * 3);
    let s = 7;
    const zufall = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < n; i++) {
      const a = zufall() * Math.PI * 2;
      const h = 0.08 + zufall() * 0.9;
      const r = Math.sqrt(1 - h * h);
      pos.set([Math.cos(a) * r * 900, h * 900, Math.sin(a) * r * 900], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.sterne = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xf3e6c8, size: 2, sizeAttenuation: false, fog: false }));
    this.szene.add(this.sterne);
  }

  // Himmelskuppel: Farbverlauf nach Höhe über dem Horizont, am Horizont genau die Nebelfarbe (kein harter Rand).
  #himmelKuppel() {
    const m = new THREE.ShaderMaterial({
      uniforms: { oben: { value: new THREE.Color() }, horizont: { value: new THREE.Color() } },
      vertexShader: 'varying vec3 vRichtung; void main(){ vRichtung = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 oben; uniform vec3 horizont; varying vec3 vRichtung; void main(){ float h = normalize(vRichtung).y; gl_FragColor = vec4(mix(horizont, oben, smoothstep(0.0, 0.55, h)), 1.0);\n#include <colorspace_fragment>\n}',
      side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, toneMapped: false,
    });
    const k = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), m);
    k.scale.setScalar(50);
    k.renderOrder = -1;
    k.frustumCulled = false;
    k.onBeforeRender = (r, s, kamera) => { k.position.copy(kamera.position); k.updateMatrixWorld(); };
    this.szene.add(k);
    return k;
  }

  setNacht(nacht) {
    this.nacht = nacht;
    if (!this.kuppel) this.kuppel = this.#himmelKuppel();
    const farben = nacht ? ['#060b20', '#22336a'] : ['#6fa8e0', '#e6e3d6'];
    this.kuppel.material.uniforms.oben.value.set(farben[0]);
    this.kuppel.material.uniforms.horizont.value.set(farben[1]);
    this.szene.fog = new THREE.Fog(farben[1], 160, 700);
    if (nacht) {
      this.himmel.color.set(0x5d72b8);
      this.himmel.groundColor.set(0x10141f);
      this.himmel.intensity = 0.32;
      this.sonne.color.set(0x9fb6ff);
      this.sonne.intensity = 0.4;
      this.renderer.toneMappingExposure = 1.0;
    } else {
      this.himmel.color.set(0xdfe9ff);
      this.himmel.groundColor.set(0x5a6a48);
      this.himmel.intensity = 1.0;
      this.sonne.color.set(0xfff1dc);
      this.sonne.intensity = 2.3;
      this.renderer.toneMappingExposure = 1.0;
    }
    this.#nebel();
    this.sterne.visible = nacht;
    for (const [name, m] of this.stoffe) this.#stoffNachTageszeit(name, m);
    for (const m of this.bodenStoffe) m.envMapIntensity = nacht ? 0.12 : 0.6;
    this.mittellinie.material.emissive.set(nacht ? 0x3a3628 : 0x000000);
    this.neuZeichnen();
  }

  // Nebel nach Kameraabstand: der Rand der Bodenfläche verschwimmt im Horizont, das Grundstück bleibt klar.
  #nebel() {
    const d = this.ganzAbstand || 60;
    this.szene.fog.near = d * 1.3;
    this.szene.fog.far = d * 1.3 + 420;
  }

  #stoffNachTageszeit(name, m) {
    if (LEUCHTEN[name] !== undefined) m.emissiveIntensity = (this.nacht ? LEUCHT_NACHT : LEUCHT_TAG) * LEUCHTEN[name];
    else if (name === 'Wasser') m.emissiveIntensity = this.nacht ? 3.0 : 1.0;
    m.envMapIntensity = this.nacht ? 0.25 : 0.8;
  }

  // Ein gemeinsames Material je Codex-Name (alle Modelle teilen es)
  #stoff(vorlage) {
    const name = stoffname(vorlage.name);
    if (this.stoffe.has(name)) return this.stoffe.get(name);
    const m = vorlage.clone();
    m.name = name;
    if (METALL[name]) {
      m.metalness = METALL[name][0];
      m.roughness = METALL[name][1];
    } else if (LEUCHTEN[name] !== undefined) {
      m.emissive = m.color.clone();
      m.roughness = 0.5;
    } else {
      m.roughness = Math.max(m.roughness, 0.6);
    }
    if (name === 'Lack' && this.farbe) m.color.set(this.farbe);
    this.#stoffNachTageszeit(name, m);
    this.stoffe.set(name, m);
    return m;
  }

  #vorlage(url) {
    if (!this.vorlagen.has(url)) {
      // Bis zu drei Versuche (schwaches Handynetz, kurz abgebrochene Verbindung)
      const holen = (versuch) => this.loader.loadAsync(url).catch((e) => {
        if (versuch >= 3) throw e;
        return new Promise((ok) => setTimeout(ok, 400 * versuch)).then(() => holen(versuch + 1));
      });
      const p = holen(1).then((gltf) => {
        const s = gltf.scene;
        s.traverse((o) => {
          if (!o.isMesh) return;
          o.material = Array.isArray(o.material) ? o.material.map((m) => this.#stoff(m)) : this.#stoff(o.material);
          o.castShadow = true;
          o.receiveShadow = true;
        });
        return s;
      });
      p.catch(() => this.vorlagen.delete(url));   // nach Fehler beim nächsten Mal neu laden
      this.vorlagen.set(url, p);
    }
    return this.vorlagen.get(url);
  }

  // platzierungen: aus montage.js. Gibt die Ladezeit in ms zurück.
  async zeige(platzierungen, farbe) {
    const t0 = performance.now();
    this.farbe = farbe;
    const lack = this.stoffe.get('Lack');
    if (lack) lack.color.set(farbe);
    const urls = [...new Set(platzierungen.map((p) => p.url))];
    await Promise.all(urls.map((u) => this.#vorlage(u)));
    const neu = new THREE.Group();
    for (const p of platzierungen) {
      const v = await this.#vorlage(p.url);
      const k = v.clone(true);       // teilt Geometrie und Material
      k.position.set(...p.pos);
      k.rotation.y = p.drehY || 0;
      k.scale.setScalar(p.groesse || 1);
      neu.add(k);
    }
    const fertig = this.#zusammenfassen(neu);
    this.szene.remove(this.inhalt);
    this.inhalt.traverse((o) => { if (o.isMesh && o.userData.eigen) o.geometry.dispose(); });
    this.inhalt = fertig;
    this.szene.add(fertig);
    this.rahmen = new THREE.Box3().setFromObject(neu);
    const [x0, x1, y0, y1] = GRUND.bereich;
    this.rahmen.union(new THREE.Box3(new THREE.Vector3(x0, 0, -y1), new THREE.Vector3(x1, 0.5, -y0)));
    this.#schatten();
    this.#grenzen();
    this.ansicht('ganz', true);
    this.neuZeichnen();
    return performance.now() - t0;
  }

  // Alle Teile mit gleichem Stoff zu einem Netz zusammenfassen: wenige Zeichenaufrufe statt Hunderte (Handy).
  #zusammenfassen(gruppe) {
    gruppe.updateMatrixWorld(true);
    const jeStoff = new Map();
    gruppe.traverse((o) => {
      if (!o.isMesh) return;
      let g = o.geometry.clone();
      for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal') g.deleteAttribute(n);
      if (!g.attributes.normal) g.computeVertexNormals();
      if (!g.index) {
        const n = g.attributes.position.count;
        g.setIndex([...Array(n).keys()]);
      }
      g.applyMatrix4(o.matrixWorld);
      if (!jeStoff.has(o.material)) jeStoff.set(o.material, []);
      jeStoff.get(o.material).push(g);
    });
    const aus = new THREE.Group();
    for (const [stoff, liste] of jeStoff) {
      const g = liste.length === 1 ? liste[0] : mergeGeometries(liste, false);
      if (liste.length > 1) liste.forEach((x) => x.dispose());
      if (!g) continue;
      const m = new THREE.Mesh(g, stoff);
      m.castShadow = true;
      m.receiveShadow = true;
      m.userData.eigen = true;
      aus.add(m);
    }
    return aus;
  }

  #schatten() {
    const b = this.rahmen;
    const mitte = b.getCenter(new THREE.Vector3());
    const r = b.getSize(new THREE.Vector3()).length() / 2;
    const richtung = new THREE.Vector3(0.55, 0.85, 0.45).normalize();   // Sonne rechts vorn oben
    this.sonne.target.position.copy(mitte);
    this.sonne.position.copy(mitte).addScaledVector(richtung, r * 2 + 20);
    const c = this.sonne.shadow.camera;
    c.left = -r; c.right = r; c.top = r; c.bottom = -r;
    c.near = 1; c.far = r * 4 + 40;
    c.updateProjectionMatrix();
    this.sonne.shadow.needsUpdate = true;
  }

  // Blickrichtung (vom Ziel zur Kamera) aus Polwinkel und Azimut in Grad
  static richtung(polGrad, aziGrad = 28) {
    const p = THREE.MathUtils.degToRad(polGrad);
    const a = THREE.MathUtils.degToRad(aziGrad);
    return new THREE.Vector3(Math.sin(p) * Math.sin(a), Math.cos(p), Math.sin(p) * Math.cos(a));
  }

  // Ziel und Abstand, bei denen alle acht Ecken des Rahmens ins Bild passen (Rand für Knöpfe und Hinweis)
  #einpassen(box, polGrad, aziGrad) {
    const dir = Ansicht.richtung(polGrad, aziGrad);
    const rechts = new THREE.Vector3(0, 1, 0).cross(dir).normalize();
    const hoch = dir.clone().cross(rechts).normalize();
    const tv = Math.tan(THREE.MathUtils.degToRad(this.kamera.fov) / 2) * 0.84;   // oben Knöpfe, unten Hinweis
    const th = Math.tan(THREE.MathUtils.degToRad(this.kamera.fov) / 2) * this.kamera.aspect * 0.92;
    const ziel = box.getCenter(new THREE.Vector3());
    const ecken = [];
    for (let i = 0; i < 8; i++) ecken.push(new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z));
    let d = 0;
    for (let runde = 0; runde < 4; runde++) {
      // Abstand so, dass jede Ecke in den Bildausschnitt passt
      d = 0;
      for (const ecke of ecken) {
        const e = ecke.clone().sub(ziel);
        const tiefe = e.dot(dir);
        d = Math.max(d, tiefe + Math.abs(e.dot(rechts)) / th, tiefe + Math.abs(e.dot(hoch)) / tv);
      }
      // Inhalt senkrecht mittig (mit Perspektive), dann noch einmal rechnen
      let yMin = Infinity;
      let yMax = -Infinity;
      for (const ecke of ecken) {
        const e = ecke.clone().sub(ziel);
        const y = e.dot(hoch) / Math.max(0.1, d - e.dot(dir));
        yMin = Math.min(yMin, y);
        yMax = Math.max(yMax, y);
      }
      ziel.addScaledVector(hoch, ((yMin + yMax) / 2) * d);
    }
    return { ziel, abstand: d * 1.02, dir };
  }

  #grenzen() {
    // Niedrige Häuser steiler von oben (das breite Grundstück füllt dann das Hochformat), hohe flacher
    const h = this.rahmen.max.y;
    const pol = h > 40 ? 76 : h > 20 ? 62 : 52;
    this.ganzBlick = this.#einpassen(this.rahmen, pol, 24);
    const ganz = this.ganzBlick.abstand;
    this.steuerung.minDistance = 7;
    this.steuerung.maxDistance = ganz * 1.6;
    this.ganzAbstand = ganz;
    this.kamera.far = Math.max(2000, ganz * 8);
    this.kamera.updateProjectionMatrix();
    this.#nebel();
  }

  // Nie unter den Boden schauen: Kamera bleibt mindestens 1,2 m über dem Boden.
  #polGrenze() {
    const minPol = THREE.MathUtils.degToRad(8);
    this.steuerung.minPolarAngle = minPol;
    const d = this.kamera.position.distanceTo(this.steuerung.target);
    if (d < 0.5) { this.steuerung.maxPolarAngle = Math.PI / 2; return; }
    const ty = this.steuerung.target.y;
    const c = THREE.MathUtils.clamp((1.2 - ty) / d, -1, 1);
    this.steuerung.maxPolarAngle = Math.max(minPol + 0.01, Math.min(Math.acos(c), THREE.MathUtils.degToRad(96)));
  }

  // Blickziele: "ganz" (ganzes Haus mit Grundstück) oder "garten" (Vorgarten nah)
  ansicht(art, sofort = false) {
    if (!this.rahmen) return;
    let blick = this.ganzBlick;
    if (art === 'garten') {
      // Vorgarten (vor dem Haus, ganze Breite, bis 3 m hoch) ins Bild, auch im schmalen Hochformat
      const [x0, x1, y0] = GRUND.bereich;
      const vorn = new THREE.Box3(new THREE.Vector3(x0, 0, 2), new THREE.Vector3(x1, 3, -y0));
      blick = this.#einpassen(vorn, 50, 14);
    }
    const ziel = blick.ziel.clone();
    const pos = blick.dir.clone().multiplyScalar(blick.abstand).add(ziel);
    if (sofort) {
      this.steuerung.target.copy(ziel);
      this.kamera.position.copy(pos);
      this.flugDaten = null;
      this.#polGrenze();
      this.steuerung.update();
    } else {
      this.flugDaten = { t0: performance.now(), dauer: 700, vonZiel: this.steuerung.target.clone(), vonPos: this.kamera.position.clone(), ziel, pos };
    }
    this.neuZeichnen();
  }

  #flug() {
    const f = this.flugDaten;
    if (!f) return false;
    const t = Math.min(1, (performance.now() - f.t0) / f.dauer);
    const e = t * t * (3 - 2 * t);
    this.steuerung.target.lerpVectors(f.vonZiel, f.ziel, e);
    this.kamera.position.lerpVectors(f.vonPos, f.pos, e);
    if (t >= 1) this.flugDaten = null;
    return true;
  }

  // Nur für Prüfungen: Zahlen zur Szene
  zahlen() {
    let dreiecke = 0;
    let netze = 0;
    this.inhalt.traverse((o) => {
      if (!o.isMesh) return;
      netze++;
      const g = o.geometry;
      dreiecke += (g.index ? g.index.count : g.attributes.position.count) / 3;
    });
    return { netze, dreiecke: Math.round(dreiecke), dateien: this.vorlagen.size, stoffe: this.stoffe.size,
      hoehe: this.rahmen ? +this.rahmen.max.y.toFixed(2) : 0 };
  }
}
