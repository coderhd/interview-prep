# ESLint & Prettier Deep Dive: Flat Config, AST Rule Authoring & Tooling Architecture

> **Domain**: Engineering Tools, Testing & Quality (`skills/04-tools-quality/`)  
> **Priority Tier**: `Tier 3` (Static Analysis & Code Quality)  
> **Target Roles**: Senior Frontend Engineer, Developer Experience (DX) Engineer, Platform Architect  
> **Resume Alignment**: *American Express* (Enterprise Monorepo Flat Config & Custom Security Rules), *Convertcart* (High-Throughput AST Code Sanitization), *Lekhan* (TypeScript AST Type-Aware Quality Gates)

---

## 1. Header Metadata & Executive Summary

| Attribute | Specification |
| :--- | :--- |
| **Core Abstraction** | ESTree / TSESTree Abstract Syntax Tree (AST), Visitor Pattern (`Selector`), Flat Config System (`eslint.config.js`), Doc AST Pretty-Printing Engine |
| **Target Seniority** | Senior Frontend (L5) $\rightarrow$ Staff DX / Platform Architect (L6) |
| **Ecosystem Versions** | ESLint v9+ (Flat Config Native), `@typescript-eslint` v8+, Prettier v3+ |
| **Key Directives** | Strictly separate code-quality linting (ESLint) from layout formatting (Prettier), write custom AST rules with auto-fixers, optimize type-aware linting using `projectService: true` |

Static analysis is the first line of defense in enterprise software engineering. Modern static analysis operates by parsing source code into an **Abstract Syntax Tree (AST)** and applying deterministic visitor traversals to catch runtime bugs, security vulnerabilities, and anti-patterns before compilation.

Senior and Staff engineers must understand the architectural shift from legacy cascading `.eslintrc.*` files to modern **Flat Config arrays (`eslint.config.js`)**, the division of responsibilities between ESLint and Prettier, how to author custom AST lint rules with automated fixers, and how to scale type-aware linting across massive monorepos without causing CI bottlenecks.

---

## 2. Mental Model & Internal Architecture

### 2.1 ESLint Parser & AST Visitor Pipeline

```mermaid
graph TD
    subgraph Input ["Source Code (.ts / .tsx)"]
        Source["const total = calculate(amount);"]
    end

    subgraph ParserPhase ["1. Parser Phase (@typescript-eslint/parser)"]
        Lexer["Lexical Analysis (Tokens)"]
        ASTBuilder["Syntactic Analysis (TSESTree AST)"]
        TypeChecker["TypeScript Type Checker API (Type Symbols)"]
        
        Lexer --> ASTBuilder
        TypeChecker -.->|Type-aware queries| ASTBuilder
    end

    subgraph TraversalPhase ["2. AST Traversal & Rule Evaluation (Visitor Pattern)"]
        RootNode["Program Node"]
        VarDecl["VariableDeclaration (kind: 'const')"]
        VarDeclarator["VariableDeclarator (id: 'total')"]
        CallExpr["CallExpression (callee: 'calculate')"]
        
        RootNode --> VarDecl --> VarDeclarator --> CallExpr
    end

    subgraph RulesEngine ["3. Lint Rules & Fixers"]
        Rule1["no-unused-vars (Inspects Scope Manager)"]
        Rule2["custom/enforce-safe-calc (Inspects CallExpression)"]
        Fixer["Rule Fixer Pipeline (Linter.verifyAndFix)"]
        
        CallExpr --> Rule2
        VarDeclarator --> Rule1
        Rule1 --> Fixer
        Rule2 --> Fixer
    end

    Source --> Lexer
    ASTBuilder --> TraversalPhase
```

#### The AST Node Hierarchy:
Every JavaScript/TypeScript construct maps to a standard **ESTree** node type:
- `VariableDeclaration`: `const x = 10;`
- `FunctionDeclaration` / `ArrowFunctionExpression`: `() => {}`
- `JSXElement` / `JSXOpeningElement`: `<button onClick={handleClick}>Submit</button>`
- `CallExpression`: `fetch('/api')`

ESLint traverses the AST using the **Visitor Pattern**, emitting enter/exit events at each node that match rule selector queries.

---

### 2.2 Legacy Cascading Config vs. ESLint Flat Config (`eslint.config.js`)

ESLint v9 completely deprecated the legacy `.eslintrc.*` system in favor of **Flat Config**.

```mermaid
graph TD
    subgraph LegacyConfig ["❌ Legacy .eslintrc (Cascading & Fragile)"]
        RootRC[".eslintrc.js (root: true)"]
        SubRC["packages/app/.eslintrc.js (Extends root)"]
        PluginHell["plugins: ['react', '@typescript-eslint'] (String-based resolution)"]
        RootRC --> SubRC --> PluginHell
        Note1["Problems: Magic string resolution, slow cascading filesystem lookups, un-composable overrides"]
    end

    subgraph FlatConfig ["✅ Modern Flat Config: eslint.config.js (Explicit Array)"]
        ArrayDef["export default [ ... ] (Plain JS Array)"]
        Obj1["{ ignores: ['dist/**', 'node_modules/**'] }"]
        Obj2["{ files: ['**/*.ts'], languageOptions: { parser: tsParser } }"]
        Obj3["{ files: ['**/*.tsx'], plugins: { react: reactPlugin }, rules: { ... } }"]
        ArrayDef --> Obj1
        ArrayDef --> Obj2
        ArrayDef --> Obj3
        Note2["Benefits: Direct JS imports, deterministic array order (last object wins), zero magic plugins"]
    end
```

---

### 2.3 ESLint vs. Prettier: The Golden Division of Responsibility

| Dimension | ESLint (Code Quality & Semantics) | Prettier (Code Style & Layout) |
| :--- | :--- | :--- |
| **Primary Focus** | **Code Quality**: Bugs, dead code, security flaws, type mismatches. | **Code Formatting**: Line wrapping, indentation, whitespace, semicolons. |
| **Mechanics** | Inspects semantic AST relationships; can warn or auto-fix syntax logic. | Discards existing formatting, parses code into **Doc AST**, and re-prints with strict print-width. |
| **Rule Examples** | `no-undef`, `no-unused-vars`, `react-hooks/exhaustive-deps`, `eqeqeq`. | `semi`, `singleQuote`, `tabWidth`, `printWidth`, `trailingComma`. |
| **Integration Anti-Pattern** | **DO NOT** use `eslint-plugin-prettier` (slows down ESLint by re-running Prettier in AST loop). | **DO** use `eslint-config-prettier` (turns off conflicting ESLint layout rules). |

---

## 3. Production Decisions & Trade-Offs

### 3.1 Standard Linting vs. Type-Aware Linting (`projectService`)

| Feature | Standard AST Linting | Type-Aware Linting (`@typescript-eslint`) |
| :--- | :--- | :--- |
| **Rules Enabled** | `no-var`, `prefer-const`, `no-debugger` | `no-floating-promises`, `strict-boolean-expressions`, `no-misused-promises` |
| **Parser Overhead** | Ultra-Fast ($\approx 100\text{ms}$ for 1,000 files) | Slower (Requires building full TS type program) |
| **Bug Prevention Power** | Catches syntax and variable scope mistakes | Catches critical unhandled Promise rejections and type coercion bugs |
| **Optimization Strategy** | Native parallelization | Use `projectService: true` (re-uses TypeScript language service cache) |

---

## 4. Senior & Staff Interview Scenarios

### 4.1 Deep Conceptual Q&A

#### Q1: Why is the rule `@typescript-eslint/no-floating-promises` critical in modern async codebases, and how does ESLint's type-checker detect it?
> **Staff-Level Answer**:
> In JavaScript/TypeScript, when an asynchronous function (`Promise`) is invoked without `await`, `.then()`, `return`, or `void`, it is termed a **floating promise**. If that promise rejects, it causes an unhandled promise rejection that can crash Node.js processes or silently fail in browser event handlers.
> 
> **Detection Mechanics**:
> Standard AST parsers only see `CallExpression: fetch()`. They cannot tell if `fetch()` returns a `Promise`, a `string`, or `void`.
> With type-aware linting enabled, `@typescript-eslint/parser` provides the ESLint rule with access to the TypeScript **TypeChecker API**:
> 1. The rule queries `typeChecker.getTypeAtLocation(node)`.
> 2. It inspects the resolved type symbol: if the type extends `PromiseLike<any>` or `Promise<any>`, and the parent node is an `ExpressionStatement` (not awaited, assigned, or returned), the rule flags a violation.

#### Q2: How do `husky` and `lint-staged` optimize developer workflow in high-velocity teams?
> **Staff-Level Answer**:
> Running `eslint .` across a 50,000-file repository takes 45-90 seconds. If executed on every `git commit`, developers will bypass git hooks with `--no-verify`.
> 
> **`husky` + `lint-staged` Architecture**:
> 1. `husky` registers a lightweight `.husky/pre-commit` hook triggered on `git commit`.
> 2. `lint-staged` inspects Git's index to identify **only the files currently staged for commit** (`git diff --staged --name-only`).
> 3. It runs ESLint and Prettier **only against those staged files** (e.g., 3 files instead of 50,000), reducing pre-commit hook execution time to $< 400\text{ms}$.
> 4. If fixers modify files, `lint-staged` automatically stages the fixed files back into the commit.

#### Q3: What is the Doc AST in Prettier, and why does Prettier claim formatting is a "solved problem"?
> **Staff-Level Answer**:
> Traditional formatters used regular expressions or AST modifications that fought each other. 
> Prettier works in two distinct phases:
> 1. **Parse & Strip**: Parses the source code into an AST and completely strips all existing indentation, newlines, and whitespace.
> 2. **Doc AST Intermediate Representation**: Transforms the AST into an intermediate layout representation called a **Doc** composed of primitives: `concat`, `group`, `indent`, `line`, and `softline`.
> 3. **The Layout Solver**: Prettier treats formatting as an optimization problem: it measures the length of each `group`. If the group fits within `printWidth` (e.g., 80 characters), it prints it on a single line; if it exceeds `printWidth`, it breaks on `line` boundaries and indents. This eliminates all manual formatting debates permanently.

---

### 4.2 Live Coding Challenge: Custom Type-Safe ESLint Rule with Auto-Fixer & Test Suite

**Requirements**:
- Author a custom ESLint rule in strict TypeScript: `enforce-accessible-button-type`.
- The rule must inspect all `<button>` JSX elements. If a `<button>` tag does not explicitly declare a `type` attribute (`type="button"`, `type="submit"`, or `type="reset"`), flag an error (because the default browser type in forms is `submit`, causing accidental form triggers).
- Provide an automatic fixer (`fixer.insertTextAfter`) that inserts `type="button"`.
- Write complete unit tests using `RuleTester`.

```typescript
import { ESLintUtils, type TSESTree } from '@typescript-eslint/utils';

// ---------------------------------------------------------------------------
// 1. Rule Definition & Metadata
// ---------------------------------------------------------------------------
export const createRule = ESLintUtils.RuleCreator(
	(name) => `https://github.com/my-org/eslint-rules/blob/main/docs/${name}.md`
);

export type MessageIds = 'missingButtonType' | 'invalidButtonType';
export type Options = [];

export const enforceAccessibleButtonTypeRule = createRule<Options, MessageIds>({
	name: 'enforce-accessible-button-type',
	meta: {
		type: 'problem',
		docs: {
			description: 'Enforce explicit type attribute on native button JSX elements to prevent unintended form submissions',
		},
		fixable: 'code',
		schema: [], // No custom options required
		messages: {
			missingButtonType:
				'Native <button> JSX elements must specify an explicit type attribute ("button", "submit", or "reset").',
			invalidButtonType:
				'Invalid button type "{{ type }}". Must be one of "button", "submit", or "reset".',
		},
	},
	defaultOptions: [],
	create(context) {
		return {
			JSXOpeningElement(node: TSESTree.JSXOpeningElement) {
				// Only inspect native <button> elements (ignore custom <CustomButton>)
				if (node.name.type !== 'JSXIdentifier' || node.name.name !== 'button') {
					return;
				}

				// Find the 'type' attribute if present
				const typeAttribute = node.attributes.find(
					(attr): attr is TSESTree.JSXAttribute =>
						attr.type === 'JSXAttribute' &&
						attr.name.type === 'JSXIdentifier' &&
						attr.name.name === 'type'
				);

				// Case 1: Missing 'type' attribute
				if (!typeAttribute) {
					context.report({
						node,
						messageId: 'missingButtonType',
						fix(fixer) {
							// Insert type="button" immediately after '<button'
							return fixer.insertTextAfter(node.name, ' type="button"');
						},
					});
					return;
				}

				// Case 2: Attribute exists, validate value
				if (
					typeAttribute.value &&
					typeAttribute.value.type === 'Literal' &&
					typeof typeAttribute.value.value === 'string'
				) {
					const validTypes = new Set(['button', 'submit', 'reset']);
					const val = typeAttribute.value.value;
					if (!validTypes.has(val)) {
						context.report({
							node: typeAttribute,
							messageId: 'invalidButtonType',
							data: { type: val },
						});
					}
				}
			},
		};
	},
});

// ---------------------------------------------------------------------------
// 2. Comprehensive RuleTester Verification Suite
// ---------------------------------------------------------------------------
import { RuleTester } from '@typescript-eslint/rule-tester';

const ruleTester = new RuleTester({
	parser: '@typescript-eslint/parser',
	parserOptions: {
		ecmaFeatures: {
			jsx: true,
		},
	},
});

ruleTester.run('enforce-accessible-button-type', enforceAccessibleButtonTypeRule, {
	valid: [
		{ code: '<button type="button">Click Me</button>' },
		{ code: '<button type="submit">Submit Form</button>' },
		{ code: '<button type="reset">Clear Form</button>' },
		{ code: '<CustomButton>Custom Component</CustomButton>' }, // Ignored
		{ code: '<div>Not a button</div>' },
	],
	invalid: [
		{
			code: '<button>Click Me</button>',
			output: '<button type="button">Click Me</button>',
			errors: [{ messageId: 'missingButtonType' }],
		},
		{
			code: '<button className="btn">Save</button>',
			output: '<button type="button" className="btn">Save</button>',
			errors: [{ messageId: 'missingButtonType' }],
		},
		{
			code: '<button type="invalid-type">Action</button>',
			errors: [{ messageId: 'invalidButtonType', data: { type: 'invalid-type' } }],
		},
	],
});
```

---

### 4.3 System Design: Enterprise Shared Monorepo Linting Architecture

```mermaid
graph TD
    subgraph OrgNpm ["@enterprise/lint-config (Sharable Flat Config NPM Package)"]
        BaseConfig["base.js (ESLint Core Rules + Import Order)"]
        TSConfig["typescript.js (TSESTree + Type-Aware Safety)"]
        ReactConfig["react.js (React 18/19 + Hooks + JSX A11y)"]
        PrettierConfig["prettier.js (eslint-config-prettier reset)"]
    end

    subgraph MonorepoProjects ["Enterprise Monorepo Workspace (pnpm / Turborepo)"]
        AppWeb["apps/banking-web/eslint.config.js"]
        AppMobile["apps/rewards-mobile/eslint.config.js"]
        LibCore["packages/core-utils/eslint.config.js"]
    end

    BaseConfig --> AppWeb
    TSConfig --> AppWeb
    ReactConfig --> AppWeb
    PrettierConfig --> AppWeb

    BaseConfig --> LibCore
    TSConfig --> LibCore
    PrettierConfig --> LibCore

    subgraph FastCIGate ["CI Lint Pipeline (< 45 seconds)"]
        ProjectService["TypeScript Project Service (projectService: true)"]
        LintCache["ESLint Cache (.eslintcache keyed by file hash)"]
        AppWeb --> LintCache
        LintCache --> ProjectService
    end
```

---

### 4.4 Real-World Root Cause Analysis: 18-Minute CI Lint Bottleneck

#### The Incident Post-Mortem:
- **Symptom**: In American Express's monorepo CI pipeline, the `lint` job time surged from $1\text{ minute}$ to $18.5\text{ minutes}$, delaying pull request feedback for over 150 engineers.
- **Triage & Profiling**:
  - Ran ESLint with timing diagnostics: `TIMING=1 npx eslint .`.
  - Discovered that parsing files took 92% of total runtime, specifically inside `@typescript-eslint/parser`.
  - The configuration was set to:
    ```javascript
    parserOptions: {
        project: ['./tsconfig.json', './apps/*/tsconfig.json', './packages/*/tsconfig.json'],
    }
    ```
- **Root Cause**: For every individual file linted, TypeScript rebuilt the entire program AST from scratch across all globs, creating an $\mathcal{O}(M \times N)$ memory allocation explosion.
- **The Fix**:
  1. Migrated configuration to modern Flat Config using `projectService: true`:
     ```javascript
     languageOptions: {
         parserOptions: {
             projectService: true,
             tsconfigRootDir: import.meta.dirname,
         },
     }
     ```
  2. Enabled caching flag in CI: `eslint . --cache --cache-strategy content`.
- **Outcome**: CI lint time plunged from $18.5\text{ minutes}$ to $38\text{ seconds}$ (96.5% speedup).

---

## 5. Common Anti-Patterns & Interviewer Traps

```javascript
// ❌ Anti-Pattern 1: Using eslint-plugin-prettier
// In eslint.config.js: plugins: { prettier: eslintPluginPrettier }
// TRAP: Re-parses AST for every Prettier rule inside ESLint, doubling lint time and creating red squiggles for harmless spaces.
// FIX: Run `prettier --check .` as a standalone fast script and use `eslint-config-prettier`.

// ❌ Anti-Pattern 2: Disabling Rules Inline with eslint-disable without Reason
// eslint-disable-next-line @typescript-eslint/no-explicit-any
// TRAP: Leaks untyped values into production.
// FIX: Enforce eslint-plugin-eslint-comments to require mandatory justification comments.

// ❌ Anti-Pattern 3: Mutating AST Nodes Directly in Custom Rules
// Inside rule create: node.name = 'newName';
// TRAP: ESLint AST is immutable; direct mutation corrupts subsequent rule visitors.
// FIX: Always return text manipulations via the `fix(fixer)` callback.
```

---

## 6. Resume Talking Points (STAR Method)

### 📌 American Express (Enterprise Monorepo Flat Config & Custom Security Rules)
- **Situation**: Over 40 frontend repositories possessed fragmented `.eslintrc` configurations with contradictory formatting rules and slow 15-minute CI lint times. Several production incidents were traced to unhandled floating promises.
- **Task**: Standardize the organization on a unified, high-performance ESLint Flat Config architecture with automated type-safety enforcement.
- **Action**: Authored a centralized `@amex/eslint-config` Flat Config package utilizing `@typescript-eslint/parser` with `projectService: true`. Authored custom AST rules enforcing strict financial data sanitization (preventing logging of raw credit card tokens) and accessible button types. Integrated `husky` and `lint-staged` across all developer machines.
- **Result**: Reduced CI linting duration from 15 minutes to 42 seconds, caught 100% of floating promises before merge, and eliminated code style debates across 150+ engineers.

---

## 7. 5-Minute Rapid Refresher (Pre-Interview Cheatsheet)

- **Flat Config (`eslint.config.js`)**: Plain JavaScript array of configuration objects; evaluated in linear cascade order (last matching rule wins); replaces `.eslintrc.*`.
- **AST Visitor Pattern**: Rules register selectors (e.g. `CallExpression`, `JSXAttribute`) and receive matching AST nodes during depth-first traversal.
- **ESLint vs Prettier**: ESLint checks code correctness and AST semantics; Prettier formats layout and whitespace via Doc AST re-printing.
- **Type-Aware Linting**: Uses TypeScript compiler symbols to enforce rules like `no-floating-promises`; optimize via `projectService: true` instead of slow `parserOptions.project` globs.
- **Auto-Fixers**: Rules emit fix instructions via `fix(fixer)` (`replaceText`, `insertTextAfter`, `remove`) without mutating AST nodes in memory.
- **`lint-staged`**: Runs ESLint/Prettier only on staged Git files, reducing pre-commit hook time from minutes to milliseconds.
