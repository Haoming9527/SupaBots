export const workerSource = String.raw`
(() => {
  const fs = require('node:fs')
  const path = require('node:path')
  const { randomUUID } = require('node:crypto')
  const { spawnSync } = require('node:child_process')

  const root = path.resolve('supabots-workspace')
  const lock = path.resolve('.supabots-workspace.lock')
  const maxFileBytes = 12 * 1024
  const maxWorkspaceBytes = 48 * 1024
  const maxFiles = 20
  const maxDepth = 5
  const permittedExtensions = new Set(['.js', '.mjs', '.cjs', '.jsx', '.ts', '.tsx', '.css', '.html', '.md', '.json', '.txt'])
  const jsExtensions = new Set(['.js', '.mjs', '.cjs'])
  const starters = {
    'canJoin.js': 'function canJoin(ids, candidate, limit) {\n  return ids.length < limit\n}\n',
    'README.md': '# Room capacity exercise\n\nUpdate canJoin.js so a returning member can reconnect to a full room without taking a new seat.\n',
  }

  class WorkspaceError extends Error {}

  function status(location) {
    try { return fs.lstatSync(location) }
    catch (error) { if (error.code !== 'ENOENT') throw error; return null }
  }

  function checkText(text, message) {
    if (typeof text !== 'string' || Buffer.byteLength(text) > maxFileBytes || /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(text)) {
      throw new WorkspaceError(message)
    }
  }

  function segments(file) {
    if (typeof file !== 'string' || file.length > 180) throw new WorkspaceError('Choose a relative text file path.')
    const parts = file.split('/')
    if (parts.length > maxDepth || !parts.every(part => /^[a-z0-9][a-z0-9._-]{0,63}$/i.test(part)
      && !part.endsWith('.') && !/^node_modules$/i.test(part) && !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part))) {
      throw new WorkspaceError('Choose a relative path without hidden files or parent folders.')
    }
    if (!permittedExtensions.has(path.extname(file).toLowerCase())) throw new WorkspaceError('Choose a supported text file format.')
    return parts
  }

  function fileLocation(file, createParents = false) {
    const parts = segments(file)
    let location = root
    for (const directory of parts.slice(0, -1)) {
      location = path.join(location, directory)
      let info = status(location)
      if (!info && createParents) {
        fs.mkdirSync(location)
        info = status(location)
      }
      if (info && !info.isDirectory()) throw new WorkspaceError('This path does not lead to a workspace folder.')
    }
    location = path.join(location, parts.at(-1))
    const info = status(location)
    if (info && (!info.isFile() || info.nlink !== 1)) throw new WorkspaceError('This path does not lead to a regular workspace file.')
    return location
  }

  function read(file) {
    const location = fileLocation(file)
    if (!status(location)) throw new WorkspaceError('File not found.')
    const fd = fs.openSync(location, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0))
    try {
      const info = fs.fstatSync(fd)
      if (!info.isFile() || info.nlink !== 1 || info.size > maxFileBytes) throw new WorkspaceError('This file cannot be read by the workspace.')
      const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(fs.readFileSync(fd))
      checkText(text, 'This file cannot be read by the workspace.')
      return text
    } finally {
      fs.closeSync(fd)
    }
  }

  function collect(directory = root, relative = '', files = []) {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue
      const name = relative + entry.name
      const location = path.join(directory, entry.name)
      if (entry.isDirectory() && name.split('/').length < maxDepth) {
        collect(location, name + '/', files)
      } else if (entry.isFile() && permittedExtensions.has(path.extname(name).toLowerCase())) {
        files.push({ path: name, bytes: fs.lstatSync(location).size })
        if (files.length > maxFiles) throw new WorkspaceError('The workspace file limit has been reached.')
      }
    }
    return files
  }

  function write(file, content) {
    const location = fileLocation(file)
    checkText(content, 'Content must be text and use at most 12 KiB.')
    const existing = status(location)
    const files = collect()
    const bytes = Buffer.byteLength(content)
    const total = files.reduce((size, entry) => size + entry.bytes, 0) - (existing?.size || 0) + bytes
    if ((!existing && files.length >= maxFiles) || total > maxWorkspaceBytes) throw new WorkspaceError('The workspace file limit has been reached.')

    fileLocation(file, true)
    const temp = path.join(path.dirname(location), '.write-' + randomUUID())
    try {
      fs.writeFileSync(temp, content, { flag: 'wx', mode: 0o600 })
      fs.renameSync(temp, location)
    } finally {
      if (status(temp)) fs.unlinkSync(temp)
    }
    return { path: file, bytes }
  }

  function edit(file, oldText, newText) {
    checkText(oldText, 'Choose text to replace.')
    checkText(newText, 'Replacement must be text and use at most 12 KiB.')
    if (!oldText) throw new WorkspaceError('Choose text to replace.')
    const content = read(file)
    const match = content.indexOf(oldText)
    if (match < 0 || content.includes(oldText, match + 1)) throw new WorkspaceError('The old text must match exactly once.')
    return write(file, content.slice(0, match) + newText + content.slice(match + oldText.length))
  }

  function bash(command) {
    if (command === 'pwd') return { output: root }
    if (command === 'ls') return { output: collect().map(file => file.path).sort().join('\n') }
    const match = typeof command === 'string' && /^node --check (\S+)$/.exec(command)
    if (!match || !jsExtensions.has(path.extname(match[1]).toLowerCase())) {
      throw new WorkspaceError('Use pwd, ls, or node --check with a relative JavaScript file.')
    }
    // Paths and size are checked first. Node parses the syntax with no workspace code execution.
    read(match[1])
    const location = fileLocation(match[1])
    const checked = spawnSync(process.execPath, ['--check', '--', location], {
      cwd: root, env: {}, encoding: 'utf8', timeout: 2000, maxBuffer: 4096, windowsHide: true,
    })
    const output = String(checked.stderr || checked.stdout || '').trim().slice(0, 2000)
    return checked.status === 0 ? { output } : { ok: false, error: 'JavaScript syntax check failed.', output }
  }

  function snapshot() {
    const listing = collect().sort((a, b) => a.path.localeCompare(b.path, 'en'))
    if (listing.reduce((size, entry) => size + entry.bytes, 0) > maxWorkspaceBytes) {
      throw new WorkspaceError('The workspace snapshot exceeds the size limit.')
    }
    const files = listing.map(({ path: file }) => ({ path: file, content: read(file) }))
      .filter(file => file.content !== starters[file.path])
    return { files }
  }

  function perform() {
    const input = process.env.WORKSPACE_ACTION
    if (!input || input.length > 80 * 1024 || !/^[a-z0-9+/]+={0,2}$/i.test(input)) throw new WorkspaceError('Invalid workspace action.')
    let action
    try { action = JSON.parse(Buffer.from(input, 'base64').toString('utf8')) }
    catch { throw new WorkspaceError('Invalid workspace action.') }
    const operation = action?.operation
    if (!['read', 'write', 'edit', 'bash', 'snapshot'].includes(operation)) throw new WorkspaceError('Unknown workspace operation.')

    const existingLock = status(lock)
    if (existingLock?.isFile() && existingLock.nlink === 1 && Date.now() - existingLock.mtimeMs > 10000) fs.unlinkSync(lock)
    let fd
    try { fd = fs.openSync(lock, 'wx', 0o600) }
    catch (error) { if (error.code === 'EEXIST') throw new WorkspaceError('The workspace is busy. Try again.'); throw error }
    try {
      if (!status(root)) fs.mkdirSync(root, { mode: 0o700 })
      if (!status(root)?.isDirectory()) throw new WorkspaceError('The workspace directory is unavailable.')
      for (const [file, content] of Object.entries(starters)) {
        const location = fileLocation(file)
        if (!status(location)) fs.writeFileSync(location, content, { flag: 'wx', mode: 0o600 })
      }
      switch (operation) {
        case 'read': return { path: action.path, content: read(action.path) }
        case 'write': return write(action.path, action.content)
        case 'edit': return edit(action.path, action.oldText, action.newText)
        case 'bash': return bash(action.command)
        case 'snapshot': return snapshot()
      }
    } finally {
      fs.closeSync(fd)
      fs.unlinkSync(lock)
    }
  }

  try {
    process.stdout.write(JSON.stringify({ ok: true, ...perform() }) + '\n')
  } catch (error) {
    const message = error instanceof WorkspaceError ? error.message : 'The workspace operation failed.'
    process.stdout.write(JSON.stringify({ ok: false, error: message }) + '\n')
  }
})()
`
