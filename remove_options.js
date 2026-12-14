const fs = require('fs');
const path = require('path');
function walk(dir) {
  let results = [];
  const list = fs.readdirSync(dir);
  list.forEach(file => {
    file = dir + '/' + file;
    const stat = fs.statSync(file);
    if (stat && stat.isDirectory()) {
      results = results.concat(walk(file));
    } else {
      if (file.endsWith('.tsx')) results.push(file);
    }
  });
  return results;
}
const files = walk('src');
files.forEach(file => {
  let content = fs.readFileSync(file, 'utf8');
  if (content.includes('className="bg-gray-900"')) {
    content = content.replace(/ className="bg-gray-900"/g, '');
    content = content.replace(/className="bg-gray-900"/g, '');
    fs.writeFileSync(file, content);
    console.log('Updated ' + file);
  }
});
