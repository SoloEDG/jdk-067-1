import { writeFileSync } from 'node:fs';

// 编译产物是 CommonJS，但项目根 package.json 声明了 "type": "module"，
// 因此在输出目录补一个类型声明再执行验证入口。
writeFileSync(new URL('../.verify/package.json', import.meta.url), '{"type":"commonjs"}\n');
await import('../.verify/verify/lift-verify.js');
await import('../.verify/verify/ui-smoke.js');
