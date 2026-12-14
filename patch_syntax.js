const fs = require('fs');
let c = fs.readFileSync('src/app/pos/POSClient.tsx', 'utf8');

c = c.replace(`        return item;
      });
    });
  };
        }
        return item;
      });
    });
  };`, `        return item;
      });
    });
  };`);

fs.writeFileSync('src/app/pos/POSClient.tsx', c);
console.log("Syntax error patched successfully");
