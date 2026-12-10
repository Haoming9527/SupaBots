export async function openWorkspace(source, filename, options = {}) {
  const { Daytona } = await import('@daytona/sdk')
  const client = new Daytona()
  const sandbox = await (client.v0 || client).create({
    language: 'javascript', ephemeral: true, autoStopInterval: 2, ...options,
  }, { timeout: 12 })
  try {
    await sandbox.fs.uploadFile(Buffer.from(source), filename, 6)
    return sandbox
  } catch (error) {
    await sandbox.delete(4, false).catch(() => {})
    throw error
  }
}
