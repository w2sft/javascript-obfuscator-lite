// Capability example 5: generators, async/await, Unicode, regex, BigInt, CommonJS.

var exportedHelper = function (value) {
  return value * 2;
};

module.exports = { exportedHelper: exportedHelper };

function* numberSequence(start) {
  var current = start;
  yield current;
  current += 1;
  yield current;
  yield current * 2;
}

async function computeAsync(value) {
  var baseValue = value + 1;
  var awaitedValue = await Promise.resolve(baseValue * 2);
  return awaitedValue + 3;
}

function handleError() {
  try {
    throw new Error("boom");
  } catch (error) {
    return "caught:" + error.message;
  }
}

var unicodeText = "café 😀 𐐀";
var pattern = /a+b/gi;
var bigValue = 12345678901234567890n;
var templateName = "World";
var iterator = numberSequence(5);

console.log("generator", iterator.next().value, iterator.next().value, iterator.next().value);
console.log("unicode", unicodeText, unicodeText.length);
console.log("regex", pattern.test("AAAB"), "a-b-c".split("-").join("+"));
console.log("bigint", String(bigValue + 1n), 10n > 5n);
console.log("template", `Hello ${templateName + "!"}`, `${1 + 2}`);
console.log("error", handleError());
console.log("commonjs", exportedHelper(21));
console.log("async-start");

(async function main() {
  console.log("async", await computeAsync(3));
  await new Promise(function (resolve) {
    setTimeout(resolve, 0);
  });
  console.log("timeout-done");
})();
