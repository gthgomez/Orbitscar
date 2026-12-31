// Ridge cells are aligned to the resolver's 40 unit navigation lattice.
export function terrain(index, home = false) {
  const blocks = [],
    gates = [];
  function chain(x, y, dx, dy, n) {
    for (let i = 0; i < n; i++, x += dx, y += dy)
      blocks.push({ left: x, top: y, right: x + 40, bottom: y + 40 });
  }
  if (home) {
    chain(80, 120, 0, 40, 5);
    chain(80, 480, 0, 40, 5);
    gates.push([100, 400]);
  } else if (!index) {
    chain(160, 160, 40, 0, 9);
    chain(640, 160, 40, 0, 8);
    gates.push([580, 180]);
    chain(680, 200, 0, 40, 4);
    chain(680, 480, 0, 40, 6);
    gates.push([700, 420]);
  } else {
    let x = [1, 4, 6, 8, 10].includes(index) ? 320 : 680;
    let y = 240 + (index % 3) * 80;
    chain(x, 80, 0, 40, (y - 80) / 40);
    chain(x, y + 120, 0, 40, (600 - y) / 40);
    gates.push([x + 20, y + 60]);
  }
  return { blocks, gates };
}
