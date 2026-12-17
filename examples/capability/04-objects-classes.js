// Capability example 4: objects, classes, inheritance, keys, collections.

var longKey = "dynamicKey";
var sharedValue = 7;
var objectValue = {
  longKey,
  [longKey + "Suffix"]: 42,
  sharedValue,
  1: "one",
  2: "two",
  methodName() {
    return this.longKey;
  },
  get doubledValue() {
    return this.dynamicKeySuffix * 2;
  }
};

var { longKey: extractedKey, dynamicKeySuffix } = objectValue;
var cloneValue = { ...objectValue, extraProperty: true };

objectValue.addedProperty = "added";
delete objectValue.methodName;
var deleted = delete cloneValue.extraProperty;

class Shape {
  constructor(name, size) {
    this.name = name;
    this.size = size;
  }

  get area() {
    return this.size * this.size;
  }

  set scale(value) {
    this.size = this.size * value;
  }

  describe() {
    return this.name + ":" + this.size;
  }

  static create(size) {
    return new Shape("square", size);
  }

  "quotedMethod"() {
    return "quoted";
  }

  1() {
    return "numeric";
  }

  ["computed" + "Method"]() {
    return "computed";
  }
}

class ColoredShape extends Shape {
  constructor(name, size, color) {
    super(name, size);
    this.color = color;
  }

  describe() {
    return super.describe() + "/" + this.color;
  }
}

var shapeValue = new ColoredShape("box", 3, "red");
shapeValue.scale = 2;

var mapValue = new Map([
  ["a", 1],
  ["b", 2]
]);
var setValue = new Set([1, 2, 2, 3]);
var entriesObject = { alpha: 1, beta: 2, gamma: 3 };

console.log("object", objectValue.longKey, objectValue[1], objectValue[2], objectValue.doubledValue);
console.log("destructure", extractedKey, dynamicKeySuffix);
console.log("clone", cloneValue.extraProperty, deleted);
console.log("class", shapeValue.describe(), shapeValue.area, shapeValue.quotedMethod(), shapeValue[1](), shapeValue.computedMethod());
console.log("inheritance", shapeValue instanceof Shape, Shape.create(4).area);
console.log("map", mapValue.get("a"), mapValue.has("b"), mapValue.size);
console.log("set", setValue.size, Array.from(setValue).join(","));
console.log("keys", Object.keys(objectValue).sort().join(","));
console.log("entries", Object.entries(entriesObject).map(function (entry) {
  return entry[0] + "=" + entry[1];
}).join(";"));
