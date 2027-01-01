// Runs the backend without Docker or MySQL (data goes to ./data). Build first: cd backend && ./mvnw package
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { mkdirSync } from 'node:fs'
const root = fileURLToPath(new URL('..', import.meta.url))
process.loadEnvFile(`${root}/.env`)
mkdirSync(`${root}/data`, { recursive: true }) // before the services race to create it
const services = ['auth-service', 'chat-service', 'notification-service', 'payment-service', 'trip-service', 'gateway']
const children = services.map((name) => {
  const child = spawn('java', ['-Xmx160m', '-XX:+UseSerialGC', '-XX:TieredStopAtLevel=1', '-jar', `backend/${name}/target/app.jar`],
    { cwd: root, env: { ...process.env, SPRING_PROFILES_ACTIVE: 'local' }, stdio: ['ignore', 'pipe', 'inherit'] })
  child.stdout.on('data', (d) => { for (const line of String(d).split('\n')) if (/Started \w+Application|WARN|ERROR|Caused by/.test(line)) console.log(`[${name}] ${line.trim()}`) })
  child.on('exit', (code) => console.log(`[${name}] stopped (${code})`))
  return child
})
const stop = () => { children.forEach((c) => c.kill()); process.exit() }
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
