// Metres, neutral pose facing +Z. Sections are [x, y, z, half-width, half-depth].
// Build in a common rest space, then bind each batch to its moving joint.
export function makeActor(THREE, role, head, surfaces = {}, bystander = false) {
  const boat = role === 'boatman';
  const shop = role === 'vendor';
  const cloth = surfaces.cloth || null;
  const wood = surfaces.wood || null;
  const dye = bystander ? 0xefe8da : boat ? 0x416b73 : shop ? 0x9c4c33 : 0x768a92;
  const border = boat ? 0x243b3e : shop ? 0x542f28 : 0x344649;
  const linen = 0xd9c5a2;
  const skin = boat ? 0xb27656 : shop ? 0xc58968 : 0xbc8061;
  const actor = new THREE.Group();
  actor.name = role;
  const v = ([x, y, z]) => new THREE.Vector3(x, y, z);
  const origins = new Map([[actor, new THREE.Vector3()]]);
  function joint(parent, name, point) {
    const bone = new THREE.Bone();
    bone.name = role + '_' + name;
    origins.set(bone, v(point));
    bone.position.copy(v(point).sub(origins.get(parent)));
    parent.add(bone);
    return bone;
  }
  const hips = joint(actor, 'hips', [0, .92, 0]);
  const chest = joint(hips, 'spine', [0, 1.04, 0]);
  const neck = joint(chest, 'neck', [0, 1.465, 0]);
  head.position.set(0, .129, .015);
  neck.add(head);

  // Sweep elliptical sections along a centreline. Transport the local axes
  // between stations to keep pleats continuous as sleeves turn at the elbow.
  const batches = new Map();
  function sweep(parent, tint, rows, sides = 16, pleat = 0, map = null, horizontal = false) {
    if (!batches.has(parent)) batches.set(parent, new Map());
    const parts = batches.get(parent);
    if (!parts.has(map)) parts.set(map, { positions: [], colors: [], uv: [], indices: [] });
    const { positions, colors, uv, indices } = parts.get(map);
    const color = new THREE.Color(tint);
    const points = rows.map(v);
    // A vessel's horizontal base and lip can have concentric sections at
    // exactly the same height. Use the axis of revolution for the whole pot.
    horizontal ||= points.every(p => p.x === points[0].x && p.z === points[0].z);
    const first = points[1].clone().sub(points[0]).normalize();
    let axis = Math.abs(first.x) > .88 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const base = positions.length / 3;
    let length = 0;
    for (let i = 0; i < rows.length; i++) {
      const before = points[Math.max(0, i - 1)];
      const after = points[Math.min(points.length - 1, i + 1)];
      const tangent = horizontal ? new THREE.Vector3(0, 1, 0) : after.clone().sub(before).normalize();
      const normal = axis.clone().cross(tangent).normalize();
      axis = tangent.clone().cross(normal).normalize();
      const center = points[i].clone().sub(origins.get(parent));
      length += points[i].distanceTo(before);
      const [, , , rx, rz = rx, occlusion = 1] = rows[i];
      const start = positions.length / 3;
      for (let j = 0; j <= sides; j++) {
        const t = (j / sides - .5) * 2 * Math.PI;
        const fold = .56 * Math.sin(7 * t + length * 11) + .28 * Math.sin(11 * t - length * 6)
          + .16 * Math.sin(4 * t + length * 25);
        // Tension lines converge on the sash, where the loose upper garment
        // bunches. The elbows gather across the grain as the forearms bend.
        let wrinkle = 0;
        if (!bystander && tint === dye && parent === chest) {
          const height = points[i].y;
          const slope = height - .065 * Math.sin(t) + .013 * Math.sin(3*t);
          const pressure = Math.exp(-((height-1.124)**2)/.012);
          wrinkle = pressure * (.044*Math.cos(91*slope) + .021*Math.sin(177*slope));
          wrinkle += Math.sin(t*14+length*17)*.022*(.5+.5*Math.cos(t));
        } else if (!bystander && tint === dye && parent !== hips) {
          const phase = length*87 + Math.sin(t*2)*1.45;
          wrinkle = .047*Math.sin(phase) + .022*Math.sin(phase*2+1);
        }
        const scale = 1 + pleat * fold + wrinkle;
        const position = center.clone().addScaledVector(axis, rx * Math.sin(t) * scale)
          .addScaledVector(normal, rz * Math.cos(t) * scale);
        const shade = Math.min(1.09, 1 + pleat * (fold * 2 - .5) + wrinkle * 3.3) * occlusion;
        const k = positions.length / 3;
        positions.push(position.x, position.y, position.z);
        colors.push(color.r * shade, color.g * shade, color.b * shade);
        uv.push(j / sides, length * 2);
        if (i && j) {
          const prev = i === 1 ? base + j : k - sides - 1;
          indices.push(prev - 1, prev, k, prev - 1, k, k - 1);
        }
      }
      // Rounded fingertips, wrists and toes need a closed end even where
      // two adjoining bones meet at different angles.
      if (tint === skin && (!i || i === rows.length - 1)) {
        const cap = positions.length / 3;
        center.addScaledVector(tangent, Math.min(rx, rz) * (i ? .55 : -.55));
        positions.push(center.x, center.y, center.z);
        colors.push(color.r * occlusion, color.g * occlusion, color.b * occlusion);
        uv.push(.5, length * 2);
        for (let j = 0; j < sides; j++) {
          if (i) indices.push(start + j, start + j + 1, cap);
          else indices.push(start + j + 1, start + j, cap);
        }
      }
    }
  }
  const robe = (parent, tint, rows, fold = .065, sides = 32) => sweep(parent, tint, rows, sides, fold, cloth);
  const cord = (parent, tint, radius, path, surface = null) =>
    sweep(parent, tint, path.map(p => [...p, radius]), 8, 0, surface);

  // A short, bloused jacket over a separate flared skirt. Waist wraps hide
  // the moving join while the shoulders and the collar rise with the breath.
  const hem = boat ? .72 : shop ? .62 : .48;
  const skirt = [[0, hem, .015, .244, .194], [0, hem + .04, .014, .24, .189],
    [0, .82, .006, .216, .157], [0, .93, 0, .193, .145], [0, 1.045, 0, .163, .115]];
  if (!bystander) {
    skirt.splice(1,0,[0,hem+.018,.015,.243,.192]);
    skirt.splice(3,0,[0,(hem+.86)/2,.01,.234,.175]);
  }
  sweep(hips,dye,skirt,48,.115,cloth,true);
  sweep(hips,border,[[0, hem - .002, .015, .249, .199], [0, hem + .019, .015, .247, .196]],48,.115,cloth,true);
  if (!bystander) {
    sweep(hips,linen,[[0,hem+.014,.015,.248,.198],[0,hem+.017,.015,.248,.198]],48,.115,cloth,true);
  }
  const skirtEnd = batches.get(hips).get(cloth).positions.length;
  sweep(chest, dye, [
    [0, 1.003, 0, .16, .113], [0, 1.05, 0, .185, .134], [0, 1.076, 0, .194, .141],
    [0, 1.11, 0, .182, .133],
    ...(bystander ? [] : [[0,1.123,0,.185,.134],[0,1.139,0,.189,.135],
      [0,1.157,0,.192,.136],[0,1.174,.001,.195,.139]]),
    [0, 1.19, .002, .196, .14], [0, 1.225,.004,.207,.141], [0, 1.27, .005, .216, .14],
    [0, 1.34, .002, .236, .122], [0, 1.375, 0, .221, .108], [0, 1.406, 0, .142, .087],
    [0, 1.43, 0, .087, .075], [0, 1.445, 0, .068, .066], [0, 1.445, 0, .045, .045]
  ], 48, .049, cloth, true);
  sweep(chest, skin, [
    [0, 1.423, 0, .059, .059, .38], [0, 1.445, .001, .056, .056, .56],
    [0, 1.456, .001, .054, .055, .71], [0, 1.473, .004, .053, .055, .59],
    [0, 1.49, .006, .057, .061, .38], [0, 1.521, .008, .06, .063, .33]
  ], 32, 0, null, true);
  robe(chest, 0xb89d74, [[0, 1.427, 0, .08, .073], [0, 1.45, 0, .066, .066],
    [0, 1.451, 0, .05, .05]], .01, 32);
  // The wearer's left lapel closes over the right. The underrobe peeks out
  // immediately inside the dark facing.
  for (const s of [-1, 1]) {
    const overlap = s === 1;
    const lapel = [[s * .059, 1.443, -.035, .024, .018], [s * .067, 1.448, .026, .026, .018],
      [s * .064, 1.408, .078, .026, .016], [s * .053, 1.344, .122, .026, .016],
      [s * .019, 1.286, .148, .026, .016], [0, 1.261, overlap ? .156 : .139, .026, .015]];
    if (overlap) lapel.push([-.067, 1.19, .143, .027, .015], [-.124, 1.128, .103, .026, .014], [-.156, 1.055, .075, .024, .015]);
    robe(chest, border, lapel, .02, 14);
    cord(chest, linen, .006, lapel.slice(0, overlap ? 6 : 5).map(([x, y, z]) => [x - s * .021, y + .004, z + .01]), cloth);
  }
  robe(hips, border, [[0, .965, 0, .19, .142], [0, .998, 0, .184, .137], [0, 1.05, 0, .191, .143]], .022);
  robe(hips, shop ? 0x3d4f50 : 0x877050, [[0, .988, 0, .189, .143], [0, 1.015, 0, .188, .141], [0, 1.039, 0, .192, .145]], .025);
  const sashStart = batches.get(hips).get(cloth).positions.length;
  for (const s of [-1, 1]) {
    robe(hips, border, [[.086 + s * .049, .77 + s * .05, .207, .022, .009],
      [.085+s*.042,.835+s*.035,.199,.022,.01],[.085 + s * .03, .87, .184, .023, .012],
      [.086+s*.018,.92,.17,.025,.013],[.086, .956, .149, .024, .011], [.09, 1.035, .128, .03, .026]], .13, 16);
  }

  for (const s of [-1, 1]) {
    const x = s * (boat ? .204 : .143);
    const z = s * (boat ? .136 : -.064);
    const shin = joint(hips, s > 0 ? 'leftLeg' : 'rightLeg', [s * .1, .90, 0]);
    const knee = (x + s * .10) * .5;
    robe(shin, 0x494844, [
      [x, .105, z, .035], [x, .20, z, .042], [knee, .34, z * .7, .054],
      [knee, .42, z * .68 + .02, .062], [knee, .439, z * .69 + .031, .086],
      [knee, .47, z * .69 + .036, .098], [knee, .51, z * .66 + .045, .089],
      [knee, .55, z * .65 + .039, .093], [s * .101, .632, z * .46, .087, .09],
      [s * .09, .75, z * .21, .082, .082], [s * .075, .93, 0, .07, .079]
    ], .085, 28);
    const wrap = boat ? 0x67604e : 0x9c9074;
    robe(shin, wrap, [[x, .088, z, .044], [x, .135, z, .052], [knee, .335, z * .7, .076], [knee, .431, z * .68 + .02, .073]], .04, 18);
    for (let j = 0; j < 6; j++) {
      const f = j / 6;
      const a = x + (knee - x) * Math.min(f * 1.4, 1);
      const b = z * (1 - .35 * f) + Math.max(f - .6, 0) * .033;
      const r = .053 + .025 * Math.min(1, f * 1.55);
      const y = .143 + f * .303;
      robe(shin, 0x514838, [[a, y, b, r], [a, y + .016, b, r + .002]], .015, 16);
    }
    if (boat) {
      sweep(shin, skin, [[x, 0, z + .044, .044, .105], [x, .036, z + .041, .051, .114],
        [x, .07, z + .024, .047, .092], [x, .143, z, .04, .046]], 16, 0, null, true);
      for (let j = 0; j < 5; j++) {
        const toe = x + s * (j - 2) * .021;
        const depth = z + .184 - .007 * j;
        sweep(shin, skin, [[toe, .034, z + .102, .012], [toe, .023, depth, .011, .018], [toe, .023, depth + .012, .002]], 8);
      }
    } else {
      sweep(shin, 0x58432e, [[x, 0, z + .06, .057, .147], [x, .017, z + .06, .064, .153], [x, .029, z + .06, .064, .152]]);
      sweep(shin, 0x302b27, [[x, .022, z + .06, .065, .154], [x, .061, z + .06, .063, .151],
        [x, .084, z + .034, .057, .112], [x, .118, z, .054, .068], [x, .138, z, .051, .055]], 18, .018, cloth, true);
      robe(shin, 0x76644e, [[x, .024, z + .06, .066, .156], [x, .034, z + .06, .066, .155]], .01, 18);
    }
  }

  // A single grip coordinate system places both the hand and its load.
  // The boatman's wrists use the same line as the pole, so both hands
  // stay closed on it as he shifts his weight.
  function grip(parent, point, wrist, s) {
    const [x, y, z] = point;
    const u = boat ? .8 : 1;
    const v = boat ? .6 : 0;
    const local = (a, b, c) => [x + u * a - v * b, y + v * a + u * b, z + c];
    sweep(parent, skin, [[...wrist, .029, .021], [...local(0, .031, -.027), .046, .027],
      [...local(0, -.011, -.031), .043, .020], [...local(0, -.028, -.025), .033, .01]], 12);
    for (let j = 0; j < 4; j++) {
      const a = (j - 1.5) * .019;
      sweep(parent, skin, [[...local(a, 0, -.031), .011], [...local(a, -.026, -.021), .011],
        [...local(a, -.032, .003), .010], [...local(a, -.019, .027), .009],
        [...local(a, .004, .032), .008], [...local(a, .011, .03), .004]], 8);
      // A bent fingertip leaves only the rounded nail visible against the pole.
      sweep(parent, boat ? 0xc88e71 : 0xd29c7b, [
        [...local(a,-.009,.039),.002,.001],[...local(a,-.005,.040),.005,.0013],
        [...local(a,.003,.040),.0045,.001],[...local(a,.005,.039),.002,.0008]
      ],8);
    }
    sweep(parent, skin, [[...local(-s * .031, .03, -.028), .02], [...local(-s * .039, .032, .002), .015],
      [...local(-s * .023, .028, .023), .013], [...local(-s * .012, .018, .029), .009]], 9);
  }
  function openHand(parent, wrist) {
    const [x, y, z] = wrist;
    const point = (a, b, c) => shop
      ? [x + a + b * .19, y + .81 * b - c * .55, z + .55 * b + c * .81]
      : [x + c, y - b, z - a];
    sweep(parent, skin, [[...wrist, .029, .022], [...point(0, .045, 0), .043, .024],
      [...point(0, .086, 0), .042, .016], [...point(0, .098, 0), .025, .008]], 14);
    for (let j = 0; j < 4; j++) {
      const a = (j - 1.5) * .021;
      const length = [.075, .082, .076, .06][j];
      sweep(parent, skin, [[...point(a, .082, 0), .011], [...point(a * 1.15, .09 + length * .45, .005), .01],
        [...point(a * 1.29, .09 + length * .77, .013), .009], [...point(a * 1.34, .09 + length, .022), .007],
        [...point(a * 1.34, .094 + length, .023), .003]], 8);
    }
    sweep(parent, skin, [[...point(-.021, .034, .004), .021], [...point(-.046, .051, .014), .016],
      [...point(-.06, .077, .022), .012], [...point(-.067, .092, .027), .006]], 10);
    if (shop) {
      // Thenar pad and the creases of the open palm.
      sweep(parent, skin, [[...point(-.01,.023,.011),.009],[...point(-.017,.04,.016),.016,.011],
        [...point(-.017,.055,.015),.014,.01],[...point(-.012,.065,.012),.006]],12);
      cord(parent,0x965e46,.0008,[point(-.026,.071,.017),point(-.004,.065,.021),point(.024,.06,.017)]);
      cord(parent,0x965e46,.0007,[point(-.016,.08,.018),point(.009,.076,.019),point(.031,.077,.014)]);
    }
  }

  function load(parent, [x, y, z]) {
    const ring = (dy, r, d = r) => [x, y + dy, z, r, d];
    const w = shop ? .087 : .167;
    const h = shop ? .128 : .204;
    cord(parent, 0x755332, .013, [[x - w, y - h, z], [x - w, y - .065, z], [x - w * .86, y - .016, z],
      [x - w * .56, y, z], [x + w * .56, y, z], [x + w * .86, y - .016, z], [x + w, y - .065, z], [x + w, y - h, z]], wood);
    if (shop) {
      const glaze = 0x675239;
      sweep(parent, glaze, [ring(-.308, .012), ring(-.308, .063), ring(-.277, .082), ring(-.204, .103),
        ring(-.155, .101), ring(-.13, .088), ring(-.098, .044), ring(-.073, .041), ring(-.067, .049), ring(-.06, .048), ring(-.061, .032)], 24);
      sweep(parent, 0x322a23, [ring(-.062, .034), ring(-.063, .001)]);
      for (const dy of [-.171, -.152, -.137]) sweep(parent, 0xb7a17d, [ring(dy, .105), ring(dy + .005, .103)], 24);
    } else {
      sweep(parent, 0x986438, [ring(-.398, .005), ring(-.394, .117), ring(-.367, .128), ring(-.204, .17)], 24, .022, wood);
      for (let j = 0; j < 14; j++) {
        const r = .128 + j * .0036;
        const dy = -.38 + j * .0137;
        sweep(parent, j === 13 ? 0x633b1e : 0xc0955b, [ring(dy, r), ring(dy + .005, r + .004), ring(dy + .011, r)], 24, .014, wood);
      }
      for (let j = 0; j < 18; j++) {
        const a = 2 * Math.PI * j / 18;
        const stave = (dy, r) => [x + Math.sin(a) * r, y + dy, z + Math.cos(a) * r];
        cord(parent, 0x925f2e, .0045, [stave(-.38, .13), stave(-.2, .176)], wood);
      }
      robe(parent, linen, [ring(-.26, .127), ring(-.186, .161), ring(-.137, .126), ring(-.117, .068), ring(-.1, .015)], .13, 24);
    }
  }

  const grips = boat ? [[-.254, .944, .374], [.234, 1.31, .374]] : bystander ? [] : [[-.364, .757, .15]];
  if (boat) {
    const tip = x => [x, grips[0][1] + (x - grips[0][0]) * .75, .374];
    cord(chest, 0xd0a46d, .019, [tip(-2.26), tip(1.15)], wood);
    for (let j = 0; j < 10; j++) {
      const x = -2.17 + .349 * j;
      cord(chest, 0x866033, .021, [tip(x), tip(x + .015)], wood);
    }
  }
  let freeArm;
  for (const [i, s] of [-1, 1].entries()) {
    const shoulder = [.191 * s, 1.319, 0];
    const elbow = boat ? [s * .333, s < 0 ? 1.068 : 1.109, s < 0 ? .124 : .176]
      : s < 0 ? [-.301, 1.045, .052] : shop ? [.343, 1.115, .159] : [.304, 1.064, .111];
    const wrist = boat ? (s < 0 ? [-.285, .996, .321] : [.261, 1.308, .305])
      : s < 0 ? [-.36, .839, .137] : shop ? [.49, 1.278, .329] : [.287, .818, .182];
    const arm = joint(chest, s > 0 ? 'leftArm' : 'rightArm', shoulder);
    const forearm = joint(arm, s > 0 ? 'leftForearm' : 'rightForearm', elbow);
    const upper = t => v(shoulder).lerp(v(elbow), t).toArray();
    const lower = t => v(elbow).lerp(v(wrist), t).toArray();
    robe(arm, dye, [[...upper(-.18), .034], [...upper(-.078), .073], [...upper(.12), .089],
      [...upper(.4), .086], [...upper(.56),.087],[...upper(.625),.094],[...upper(.695),.089],
      [...upper(.76), .094], [...upper(.86), .089], [...upper(.995), .10],
      [...upper(1.119), .086], [...upper(1.225), .057], [...upper(1.25), .008]], .084, 28);
    const end = boat ? .435 : shop ? .64 : .874;
    robe(forearm, dye, [[...lower(-.02), .091], [...lower(end * .56), .094],
      [...lower(end * .68),.098],[...lower(end * .81), .083], [...lower(end), .076], [...lower(end + .018), .037]], .067, 26);
    if (!bystander) {
      robe(forearm, linen, [[...lower(end-.067),.098],[...lower(end-.053),.098]],.039,26);
    }
    robe(forearm, boat ? 0x91876b : border, [[...lower(end - .129), .088],
      [...lower(end - .084), .096], [...lower(end + .025), .087], [...lower(end + .033), .028]], .039, 26);
    sweep(forearm, skin, [[...lower(.01), .047], [...lower(.28), .051, .046],
      [...lower(.68), .038, .034], [...wrist, .032, .026], [...lower(1.06), .029, .024]], 16);
    if (grips[i]) {
      grip(forearm, grips[i], wrist, s);
      if (!boat) load(forearm, grips[i]);
    } else {
      if (bystander) sweep(forearm, skin, [[...wrist,.028],[...lower(1.29),.038],[...lower(1.56),.006]],8);
      else openHand(forearm, wrist);
      freeArm = forearm;
    }
  }

  const materials = new Map();
  for (const [parent, parts] of batches) {
    for (const [map, data] of parts) {
      const meshData = new THREE.BufferGeometry();
      meshData.setAttribute('position', new THREE.Float32BufferAttribute(data.positions, 3));
      meshData.setAttribute('color', new THREE.Float32BufferAttribute(data.colors, 3));
      meshData.setAttribute('uv', new THREE.Float32BufferAttribute(data.uv, 2));
      meshData.setIndex(data.indices);
      meshData.computeVertexNormals();
      if (!bystander && parent === hips && map === cloth) {
        actor.userData.updateCloth = clothMotion(meshData, chest, hem, skirtEnd, sashStart);
      }
      if (!materials.has(map)) materials.set(map, new THREE.MeshStandardMaterial({
        map, vertexColors: true, roughness: map === cloth ? .94 : .75, side: THREE.DoubleSide
      }));
      const part = new THREE.Mesh(meshData, materials.get(map));
      part.receiveShadow = part.castShadow = true;
      parent.add(part);
    }
  }

  const time = boat ? 5.6 : shop ? 4.5 : 6.2;
  const track = (bone, axis, values) => new THREE.NumberKeyframeTrack(
    bone.name + '.rotation[' + axis + ']', [0, .24 * time, .5 * time, .75 * time, time], values, THREE.InterpolateSmooth);
  const tracks = [
    track(chest, 'x', boat ? [.089, .121, .075, .055, .089] : [.013, .002, -.009, .002, .013]),
    track(chest, 'y', boat ? [-.078,.022,.096,-.009,-.078] : [-.046, 0, .062, .009, -.046]),
    track(chest, 'z', boat ? [-.041,.024,.068,-.011,-.041] : [0,-.022,.005,.02,0]),
    track(neck, 'y', boat ? [.034,.26,.12,-.25,.034] : [0, .185, .096, -.167, 0]),
    track(neck, 'x', boat ? [-.22, -.25, -.199, -.164, -.22] : [.017, -.03, -.07, -.04, .017])
  ];
  if (freeArm) tracks.push(track(freeArm, 'x', shop ? [0, -.26, -.09, -.18, 0] : [0, -.05, -.01, .05, 0]));
  const mixer = new THREE.AnimationMixer(actor);
  const clip = new THREE.AnimationClip(role + '_idle', time, tracks);
  mixer.clipAction(clip).play();
  actor.userData.mixer = mixer;
  return actor;
}

// Two independent damped pendula, one for the weighted hem and another
// for the lighter waist ties. Pin the upper rows and bend by distance from
// the belt. The rest coordinates are never integrated, avoiding mesh drift.
function clothMotion(geometry, chest, hem, skirtEnd, sashStart) {
  const position = geometry.attributes.position;
  const rest = position.array.slice();
  const pendula = [{angle:0, speed:0, length:1-hem}, {angle:0,speed:0,length:.23}];
  let lastYaw = chest.rotation.y;
  return (dt, time, wind=.5) => {
    if (!(dt>0) || !Number.isFinite(time)) return;
    const duration = Math.min(dt,.08);
    const steps = Math.ceil(duration*90);
    const h = duration/steps;
    const yawRate = Math.max(-1,Math.min(1,(chest.rotation.y-lastYaw)/duration));
    lastYaw = chest.rotation.y;
    const gust = Math.min(1,Math.max(0,wind))*(.68+.41*Math.sin(time*2.7)+.28*Math.sin(time*4.7));
    for (let j=0;j<2;j++) {
      const p=pendula[j];
      const force = gust*(j ? 2.4 : 1.18) - yawRate*1.4;
      for (let s=0;s<steps;s++) {
        p.speed += h*((force-9.81*Math.sin(p.angle))/p.length - p.speed*5.7);
        p.angle += h*p.speed;
      }
    }
    for (let i=0;i<rest.length;i+=3) {
      if (i>=skirtEnd && i<sashStart) continue;
      const tie = i>=sashStart;
      const p = pendula[tie ? 1 : 0];
      const drop = Math.max(0,.08-rest[i+1]);
      const angle = p.angle*Math.min(1,drop/p.length);
      const displacement = drop*Math.sin(angle);
      // Allow a little more lift on the downwind side of each pleat.
      position.array[i] = rest[i]+displacement*(tie ? 1 : .48+.42*rest[i]/.25);
      position.array[i+1] = rest[i+1] + drop*(1-Math.cos(angle));
      position.array[i+2] = rest[i+2]+Math.abs(displacement)*(tie ? .46 : .29*rest[i+2]/.21);
    }
    position.needsUpdate = true;
    geometry.computeVertexNormals();
  };
}
