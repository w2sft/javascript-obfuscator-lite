// Capability example 1: strings, literals, operators, properties, assignments.

var longVariableName = 12345;
var negativeNumber = -42;
var decimalNumber = 3.5;
var largeNumber = 65536;
var booleanTrue = true;
var booleanFalse = false;
var textValue = "Hello, world!";
var emptyValue = "";
var singleValue = "x";
var unicodeValue = "café 😀 𐐀";

var objectValue = {
  propertyName: "value",
  1: "one",
  2: "two"
};

var assignedValue;
assignedValue = "assigned literal";

objectValue.extraValue = 6789;
objectValue.extraValue += 1;

var sumValue = longVariableName + negativeNumber;
var arithmeticValue = sumValue * 2 - (decimalNumber + 3);
var comparisonValue = arithmeticValue > 1000 && booleanTrue !== booleanFalse;
var exponentValue = 2 ** 10;
var bitwiseValue = (7 & 3) | 8;
var ternaryValue = booleanTrue ? "yes" : "no";
var arrayValue = [textValue, unicodeValue, emptyValue, singleValue];

delete objectValue.propertyName;

console.log("numbers", longVariableName, negativeNumber, decimalNumber, largeNumber);
console.log("booleans", booleanTrue, booleanFalse, comparisonValue);
console.log("strings", textValue, emptyValue, singleValue, unicodeValue);
console.log("object", objectValue[1], objectValue[2], objectValue.extraValue, "propertyName" in objectValue);
console.log("expressions", sumValue, arithmeticValue, exponentValue, bitwiseValue, ternaryValue);
console.log("array", arrayValue.length, arrayValue.join("|"));
console.log("assigned", assignedValue);
