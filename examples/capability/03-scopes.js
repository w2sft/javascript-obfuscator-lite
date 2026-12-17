// Capability example 3: scopes, closures, shadowing, destructuring, for-in/of.

var globalCounter = 100;
var globalLabel = "global";

function makeCounter(startValue) {
  var counterValue = startValue;
  function increment(stepValue) {
    counterValue += stepValue;
    return counterValue;
  }
  return increment;
}

function shadowExample(globalCounter) {
  var localCounter = globalCounter + 1;
  {
    let blockCounter = localCounter + 1;
    console.log("block", blockCounter);
  }
  return localCounter;
}

function blockFunctionExample() {
  if (true) {
    function innerFunction() {
      return "inner";
    }
  }
  return innerFunction();
}

function shadowedFunction(shadowedFunction) {
  return shadowedFunction + 1;
}

function shadowedByVar() {
  var shadowedByVar = "local";
  return shadowedByVar;
}

var originalA = 1;
var originalB = 2;
var shorthandObject = { originalA, originalB };

({ originalA, originalB } = { originalA: originalB, originalB: originalA });

var firstValue;
var secondValue;
[firstValue, secondValue] = [originalA, originalB];

var catchName = "outer";
try {
  throw "inner";
} catch (catchName) {
  console.log("catch", catchName);
}

var counter = makeCounter(10);
console.log("counter", counter(1), counter(2), counter(3));
console.log("global", globalCounter, globalLabel);
console.log("shadow", shadowExample(5));
console.log("blockFunction", blockFunctionExample());
console.log("shadowedFunction", shadowedFunction(41));
console.log("shadowedByVar", shadowedByVar());
console.log("shorthand", shorthandObject.originalA, shorthandObject.originalB);
console.log("destructuring", originalA, originalB, firstValue, secondValue);
console.log("catchAfter", catchName);

var keyOutput = "";
for (var keyName in shorthandObject) {
  keyOutput += keyName + "=" + shorthandObject[keyName] + ";";
}
console.log("forin", keyOutput);

var valueOutput = "";
for (var valueItem of [firstValue, secondValue]) {
  valueOutput += valueItem + ";";
}
console.log("forof", valueOutput);
