// Capability example 2: control flow, loops, switch, try/catch/finally, recursion.

function computeScore(seed) {
  var total = seed;
  var index = 0;
  var label = "start";

  if (total % 2 === 0) {
    total = total + 10;
  } else {
    total = total - 3;
  }

  for (index = 0; index < 4; index += 1) {
    total += index;
  }

  while (total < 30) {
    total += 2;
  }

  switch (total % 3) {
    case 0:
      label = "zero";
      break;
    case 1:
      label = "one";
      break;
    default:
      label = "two";
  }

  try {
    if (total < 0) {
      throw new Error("negative");
    }
  } catch (error) {
    total = -1;
  } finally {
    total += 1;
  }

  return label + ":" + total + ":" + seed;
}

function findPath() {
  var result = "";
  outer: for (var row = 0; row < 3; row += 1) {
    for (var column = 0; column < 3; column += 1) {
      if (column === 1) {
        continue outer;
      }
      result += row + "" + column + ";";
    }
  }
  return result;
}

function factorial(value) {
  var result = 1;
  if (value <= 1) {
    return result;
  }
  result = value * factorial(value - 1);
  return result;
}

function tryFinally() {
  var value = 1;
  try {
    return value + 1;
  } finally {
    console.log("finally");
  }
}

function doWhileSum(limit) {
  var total = 0;
  var index = 0;
  do {
    total += index;
    index += 1;
  } while (index < limit);
  return total;
}

console.log("score", computeScore(5), computeScore(8));
console.log("path", findPath());
console.log("factorial", factorial(5));
console.log("tryFinally", tryFinally());
console.log("doWhile", doWhileSum(4));
