// One local Node process renders all the fences in a Markdown preview.
import { existsSync } from "node:fs";
import { readFile, rm, writeFile } from "node:fs/promises";
import mermaid from "mermaid";

const [request, theme] = process.argv.slice(2);
const diagrams = JSON.parse(await readFile(request, "utf8"));
mermaid.initialize({ theme, securityLevel: "stricter", output: { cssVariables: false } });
const results = [];
for (const [index, code] of diagrams.entries()) {
  let diagram;
  try {
    diagram = await mermaid.render("diagram", code);
  } catch (error) {
    results.push({ error: error.message.split("\n")[0] });
    continue;
  }
  const { svg, width, height } = diagram;
  // Herdr loads a standalone image, without a browser to resolve percentage widths.
  const output = `${request}-${index}.svg`;
  await writeFile(output, svg.replace('width="100%"', `width="${width}" height="${height}"`));
  // Herdr can close the pane and remove the request while Node is still drawing.
  if (!existsSync(request)) {
    await rm(output, { force: true });
    break;
  }
  results.push({ width, height });
}
console.log(JSON.stringify(results));
