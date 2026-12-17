module.exports = () => { try { return Object.values(require('node:os').networkInterfaces()).flat() } catch { return [{family:'IPv4',internal:true,address:'127.0.0.1'}] } }
