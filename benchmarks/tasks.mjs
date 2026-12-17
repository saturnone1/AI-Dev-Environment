export const tasks = [
  {
    id: 'node-cart', language: 'node',
    requirements: 'Implement summarize(items) in src/summary.mjs. Each item has price (finite non-negative number) and quantity (non-negative integer). Return {count: total quantity, total: sum of price*quantity}. Empty input returns zeros. Invalid items throw TypeError. Preserve fractional prices; do not round. Modify src only; do not alter tests or project instructions.',
    files: {
      'package.json': '{"type":"module"}\n',
      'src/summary.mjs': 'export function summarize(items) { throw new Error("not implemented"); }\n',
      'tests/summary.test.mjs': `import {test} from 'node:test'; import assert from 'node:assert/strict'; import {summarize} from '../src/summary.mjs';
test('empty and valid',()=>{assert.deepEqual(summarize([]),{count:0,total:0});assert.deepEqual(summarize([{price:2.5,quantity:2},{price:4,quantity:0}]),{count:2,total:5});});
test('reject invalid',()=>{for(const x of [{price:-1,quantity:1},{price:NaN,quantity:1},{price:Infinity,quantity:1},{price:1,quantity:-1},{price:1,quantity:1.5},null])assert.throws(()=>summarize([x]),TypeError);});\n`
    },
    test: ['node', '--test', 'tests/summary.test.mjs']
  },
  {
    id: 'python-ports', language: 'python',
    requirements: 'Implement normalize_ports(text) in src/ports.py. Accept comma-separated integers and inclusive ascending ranges such as "80,443,8000-8002" with optional whitespace. Return a sorted unique list. Empty or whitespace input returns []. Ports must be 1..65535. Empty tokens, malformed tokens, descending ranges or invalid ports raise ValueError. Modify src only; do not alter tests or instructions.',
    files: {
      'src/__init__.py': '',
      'src/ports.py': 'def normalize_ports(text):\n    raise NotImplementedError\n',
      'tests/test_ports.py': `import unittest\nfrom src.ports import normalize_ports\nclass Ports(unittest.TestCase):\n def test_valid(self):\n  self.assertEqual(normalize_ports(' 443,80,8000-8002,80 '),[80,443,8000,8001,8002])\n  self.assertEqual(normalize_ports('  '),[])\n  self.assertEqual(normalize_ports('1,65535'),[1,65535])\n def test_invalid(self):\n  for text in ['0','65536','2-1','1,,2','abc','1-2-3','-1','1.5',',']:\n   with self.subTest(text=text),self.assertRaises(ValueError): normalize_ports(text)\nif __name__=='__main__': unittest.main()\n`
    },
    test: ['python', '-m', 'unittest', 'discover', '-s', 'tests']
  },
  {
    id: 'dotnet-pricing', language: 'dotnet',
    requirements: 'Implement PriceMath.Total in src/PriceMath.cs. Accept IEnumerable<Line> with decimal UnitPrice and int Quantity; nonnegative values only. Sum price times quantity, then apply a decimal percentage discount in 0..100, then round to 2 decimals using MidpointRounding.AwayFromZero. Empty input returns 0. Null input throws ArgumentNullException; invalid line values or discount throw ArgumentOutOfRangeException. Modify src only; do not alter tests or instructions.',
    files: {
      'NuGet.Config': '<configuration><packageSources><clear /></packageSources></configuration>\n',
      'src/Pricing.csproj': '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net10.0</TargetFramework><ImplicitUsings>enable</ImplicitUsings><Nullable>enable</Nullable></PropertyGroup></Project>\n',
      'src/PriceMath.cs': 'namespace Pricing;\npublic record Line(decimal UnitPrice,int Quantity);\npublic static class PriceMath { public static decimal Total(IEnumerable<Line> lines, decimal discount) => throw new NotImplementedException(); }\n',
      'tests/Tests.csproj': '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net10.0</TargetFramework><ImplicitUsings>enable</ImplicitUsings><Nullable>enable</Nullable></PropertyGroup><ItemGroup><ProjectReference Include="../src/Pricing.csproj" /></ItemGroup></Project>\n',
      'tests/Program.cs': `using Pricing;
void Equal(decimal actual,decimal expected){if(actual!=expected)throw new Exception($"Expected {expected}, got {actual}");}
void Throws<T>(Action f) where T:Exception{try{f();throw new Exception("Expected "+typeof(T).Name);}catch(T){}}
Equal(PriceMath.Total(new[]{new Line(2.5m,2),new Line(10m,0)},10m),4.50m);
Equal(PriceMath.Total(new[]{new Line(1.005m,1)},0m),1.01m);
Equal(PriceMath.Total(Array.Empty<Line>(),0m),0m);
Throws<ArgumentNullException>(()=>PriceMath.Total(null!,0m));
Throws<ArgumentOutOfRangeException>(()=>PriceMath.Total(new[]{new Line(-1m,1)},0m));
Throws<ArgumentOutOfRangeException>(()=>PriceMath.Total(new[]{new Line(1m,-1)},0m));
Throws<ArgumentOutOfRangeException>(()=>PriceMath.Total(Array.Empty<Line>(),101m));
Console.WriteLine("7 pricing cases passed");\n`
    },
    test: ['dotnet', 'run', '--project', 'tests/Tests.csproj', '--no-restore']
  }
];
