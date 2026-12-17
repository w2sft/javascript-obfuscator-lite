// Run:
//   npx javascript-obfuscator-lite examples/input.js -o examples/output.js
//   node examples/output.js

function fibonacci(n) {
  if (n < 2) {
    return n;
  }
  return fibonacci(n - 1) + fibonacci(n - 2);
}

var sequence = [0, 1];

for (var index = 2; index < 10; index += 1) {
  sequence.push(sequence[index - 1] + sequence[index - 2]);
}

console.log("Fibonacci:", sequence.join(", "));
