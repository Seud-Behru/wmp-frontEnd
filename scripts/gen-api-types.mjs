import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const root = process.cwd();
const yamlPath = path.join(root, 'docs', 'openapi.yaml');
const tempJsonPath = path.join(root, 'docs', '.openapi.v3.tmp.json');
const outPath = path.join(root, 'src', 'lib', 'api', 'generated', 'schema.ts');

fs.mkdirSync(path.dirname(outPath), { recursive: true });

execSync(`npx swagger2openapi "${yamlPath}" -o "${tempJsonPath}"`, { stdio: 'inherit' });

try {
  execSync(`npx openapi-typescript "${tempJsonPath}" -o "${outPath}"`, { stdio: 'inherit' });
} finally {
  if (fs.existsSync(tempJsonPath)) {
    fs.unlinkSync(tempJsonPath);
  }
}

console.log('Generated API types at:', outPath);
