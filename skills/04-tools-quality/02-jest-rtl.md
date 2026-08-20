# Jest & React Testing Library Deep Dive: jsdom Internals, Accessible Queries & Async Testing Architecture

> **Domain**: Engineering Tools, Testing & Quality (`skills/04-tools-quality/`)  
> **Priority Tier**: `Tier 1` (Core Foundation)  
> **Target Roles**: Senior Frontend Engineer, Staff UI Engineer, Full Stack Lead  
> **Resume Alignment**: *American Express* (Mission-Critical Payment & Rewards Component Suites), *Convertcart* (Dynamic Conversion Widget Unit & Integration Testing), *DIYPC* (E-Commerce Custom Configurator Component Coverage)

---

## 1. Header Metadata & Executive Summary

| Attribute | Specification |
| :--- | :--- |
| **Core Abstraction** | jsdom Pure-JS DOM/HTML5 Engine, Accessibility Tree Queries (`aria-query`), React `act()` Reconciliation Flush, `user-event` Input Simulation Pipeline |
| **Target Seniority** | Senior (L5) $\rightarrow$ Staff UI Architect (L6) |
| **Test Environment** | Node.js Worker Threads / Child Processes, jsdom (v24+), React 18/19 Concurrent Root |
| **Key Directives** | Test behavior not implementation details, query the accessibility tree (`getByRole`), never assert internal component state or props, ensure microtask drainage before teardown |

React Testing Library (RTL) paired with Jest (or Vitest) forms the enterprise standard for unit and integration testing in modern web applications. RTL fundamentally altered UI verification philosophy: **"The more your tests resemble the way your software is used, the more confidence they can give you."** 

Achieving senior-level mastery requires understanding the boundary between the pure-JavaScript **jsdom** environment and real browser layout engines, mastering React's `act()` dispatcher for concurrent scheduling, writing resilient asynchronous assertions via `waitFor` and `findBy*`, and simulating faithful user interactions with `@testing-library/user-event` rather than synthetic `fireEvent` dispatches.

---

## 2. Mental Model & Internal Architecture

### 2.1 jsdom vs. Real Browser Layout Engine

Tests in Jest execute inside **Node.js**, where the browser environment is simulated by **jsdom**.

```mermaid
graph TD
    subgraph JestProcess ["Jest Worker (Node.js Process)"]
        subgraph jsdomLayer ["jsdom (Pure JS Emulation)"]
            DOM["DOM Tree & HTML5 Elements"]
            Events["EventTarget & Synthetic Dispatch"]
            Storage["Storage (localStorage / sessionStorage)"]
            History["History & Location APIs"]
        end
        
        subgraph ReactTestLayer ["React Testing Library & Fiber"]
            RTL["RTL Render Wrapper (DOM Container)"]
            ReactRoot["React Concurrent Root (createRoot)"]
            ActEnv["IS_REACT_ACT_ENVIRONMENT (act Scheduler Queue)"]
            UserEvent["@testing-library/user-event (Pointer / Keyboard Pipeline)"]
        end
    end

    subgraph MissingInJSDOM ["⚠️ jsdom Limitations (Not Real Browser Engine)"]
        NoLayout["No Real Layout / Reflow Calculation (getBoundingClientRect returns 0s)"]
        NoCSSOM["Partial CSSOM (No CSS animations, layout shifts, or cascade math)"]
        NoPaint["No Compositing, Painting, or GPU Acceleration"]
        NoCDP["No Direct CDP / OS-level Event Loop"]
    end

    UserEvent --> Events
    RTL --> ReactRoot
    ReactRoot --> DOM
    ActEnv -.-> ReactRoot
```

#### Crucial jsdom Boundaries to Remember in Interviews:
1. **Zero Layout Geometry**: jsdom does not compute element positions or bounding boxes. Methods like `element.getBoundingClientRect()` return all zeros `{ top: 0, left: 0, width: 0, height: 0 }` unless explicitly mocked or overridden.
2. **Missing Browser APIs**: Web APIs such as `IntersectionObserver`, `ResizeObserver`, `window.matchMedia`, `HTMLCanvasElement.getContext('2d')`, and `crypto.subtle` must be polyfilled or mocked in `setupTests.ts`.
3. **Event Bubbling vs OS Input**: `fireEvent` triggers synthetic `document.createEvent()` dispatches directly at the element. `@testing-library/user-event` simulates the complete browser event cascade (e.g., typing `'a'` triggers `pointerOver`, `pointerEnter`, `mouseMove`, `mouseDown`, `focus`, `keyDown`, `beforeInput`, `input`, `change`, `keyUp`).

---

### 2.2 React `act()` & Asynchronous Microtask Flush Lifecycle

Under React 18/19's concurrent scheduler, state updates (`useState`, `useReducer`, `useTransition`) are batched asynchronously across scheduler lanes.

```mermaid
sequenceDiagram
    autonumber
    participant T as Test Assertion
    participant RTL as RTL (render / userEvent)
    participant Act as React act() Scope
    participant Fiber as React Fiber Reconciler
    participant DOM as jsdom Container

    T->>RTL: userEvent.click(submitButton)
    RTL->>Act: Wrap action in act(...)
    Act->>Fiber: Trigger Component Event Handler (setState)
    Note over Fiber: State transition marked as pending in Fiber Lane
    Act->>Fiber: React scheduler yields microtask
    Act->>Act: Drain Microtask Queue & Flush Passive Effects (useEffect)
    Fiber->>DOM: Commit DOM mutations (Reconciliation Complete)
    Act-->>RTL: Exit act() scope (DOM fully synchronized)
    RTL-->>T: Return control to test assertion
    T->>DOM: expect(getByRole('alert')).toBeVisible()
```

#### Why `act(...)` Warnings Occur:
If an asynchronous promise, timeout, or WebSocket message triggers a React state update **outside** of an active `act()` block, React emits the infamous warning:
`"Warning: An update to Component inside a test was not wrapped in act(...)"`
This indicates that the test code asserted on the DOM before React finished processing state transitions and updating the DOM, creating a race condition.

---

### 2.3 Query Priority Hierarchy

RTL enforces querying the DOM through the lens of assistive technology (ARIA Accessibility Tree).

```mermaid
graph TD
    Q1["1. Accessible to Everyone:<br/>getByRole(role, { name }) > getByLabelText > getByPlaceholderText > getByText > getByDisplayValue"]
    Q2["2. Semantic Queries:<br/>getByAltText > getByTitle"]
    Q3["3. Test IDs (Last Resort):<br/>getByTestId (Use only when no semantic or role-based query exists)"]
    
    Q1 --> Q2 --> Q3
    
    classDef top fill:#c8e6c9,stroke:#388e3c,stroke-width:2px;
    classDef mid fill:#fff9c4,stroke:#fbc02d,stroke-width:2px;
    classDef low fill:#ffcdd2,stroke:#d32f2f,stroke-width:2px;
    class Q1 top;
    class Q2 mid;
    class Q3 low;
```

| Query Prefix | Returns If Found | Throws If Not Found | Throws If Multiple Found | Asynchronous? | Use Case |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`getBy*`** | Single Element | ❌ YES (Instant throw) | ❌ YES | Synchronous | Elements that MUST exist immediately on render. |
| **`queryBy*`** | Single Element | ✅ NO (Returns `null`) | ❌ YES | Synchronous | Asserting non-existence (`expect(queryByRole('dialog')).not.toBeInTheDocument()`). |
| **`findBy*`** | `Promise<Element>` | ❌ YES (After timeout) | ❌ YES | Asynchronous (`waitFor`) | Elements that appear asynchronously after network responses or transitions. |
| **`getAllBy*`** | Array of Elements | ❌ YES | ✅ NO | Synchronous | Asserting on multiple rendered list items. |

---

## 3. Production Decisions & Trade-Offs

### 3.1 Unit Testing with RTL vs. E2E with Playwright

| Dimension | Jest + RTL (jsdom) | Playwright (Real Browser) |
| :--- | :--- | :--- |
| **Execution Speed** | $\approx 2\text{ms}-20\text{ms}$ per test (Ultra-fast in-memory) | $\approx 200\text{ms}-2000\text{ms}$ per test (Process startup) |
| **Rendering Accuracy** | Simulated jsdom (No layout/CSS computation) | 100% Real Browser Engine (Chromium/WebKit/Gecko) |
| **Network & Backend** | Mocked (MSW / Jest Spies) | Real Backend OR Mocked Network Routes |
| **Cost & Scalability** | Runs thousands of tests in seconds on cheap CI | Requires heavier multi-core CI compute |
| **Best Used For** | Component logic, state edge cases, accessibility tree semantics, forms | Critical user journeys, cross-page flows, payment checkouts |

---

## 4. Senior & Staff Interview Scenarios

### 4.1 Deep Conceptual Q&A

#### Q1: What is the difference between `getByRole('button', { name: 'Submit' })` and `getByText('Submit')`, and why does RTL recommend `getByRole`?
> **Staff-Level Answer**:
> `getByText('Submit')` merely searches for a DOM node containing text matching `'Submit'`. It provides zero guarantees about whether that element is interactive, keyboard accessible, or exposed correctly to screen readers (e.g., it could match a `<p>Submit</p>` or a `<div>Submit</div>` with an un-focusable `onClick` handler).
> 
> In contrast, `getByRole('button', { name: 'Submit' })` queries the **ARIA Accessibility Tree**:
> 1. It verifies that the element has the semantic role of `button` (`<button>`, `<input type="button">`, or `<div role="button" tabIndex={0}>`).
> 2. It calculates the **Accessible Name** of the element using the W3C Accessible Name and Description Computation specification (evaluating `aria-labelledby`, `aria-label`, `<label>` associations, native text content, and `title` attributes in strict priority order).
> 
> Testing against the accessibility tree ensures that if a screen reader user or keyboard user cannot operate the component, the test fails immediately in CI.

#### Q2: Why is `waitFor(() => expect(...))` with side effects an anti-pattern, and what are the internal mechanics of `waitFor`?
> **Staff-Level Answer**:
> `waitFor` works by registering a `MutationObserver` on the `container` element and executing a polling timer (default interval 50ms, timeout 1000ms). Whenever the DOM mutates or a timer ticks, it re-runs the provided callback.
> 
> **The Anti-Pattern**: If you place a side effect (such as dispatching a click, navigating, or firing an event) *inside* the `waitFor` callback:
> ```typescript
> // ❌ FATAL ANTI-PATTERN
> await waitFor(() => {
>     fireEvent.click(getByRole('button'));
>     expect(getByText('Loaded')).toBeInTheDocument();
> });
> ```
> Because `waitFor` executes its callback repeatedly on every DOM mutation, the click handler is executed multiple times in rapid succession, triggering redundant network calls, corrupted state mutations, and race conditions.
> 
> **Rule**: Side effects must occur **before** `waitFor`; `waitFor` must contain **only synchronous assertions**.

#### Q3: How do you eliminate flaky async tests caused by un-mocked timers and debounce hooks without relying on arbitrary `new Promise(resolve => setTimeout(...))`?
> **Staff-Level Answer**:
> Use Jest's modern fake timers coupled with RTL's `act()`:
> 1. Configure modern timers: `jest.useFakeTimers()`.
> 2. Perform user interaction via `userEvent.setup({ advanceTimers: jest.advanceTimersByTime })`.
> 3. Advance the virtual clock inside `act()`:
>    ```typescript
>    act(() => {
>        jest.advanceTimersByTime(300); // Fast-forward debounce delay
>    });
>    ```
> 4. Clean up timers in `afterEach(() => { jest.useRealTimers(); })` to avoid polluting subsequent tests.

---

### 4.2 Live Coding Challenge: Type-Safe Custom Render Wrapper & Async Form Component Test Suite

**Requirements**:
- Implement an enterprise-grade custom `renderWithProviders` test utility in strict TypeScript with React Context, Query Client, and Theme providers.
- Implement and test a complex `AsyncRegistrationForm` component with async email uniqueness validation, password strength validation, optimistic submission, and error boundary handling.
- Verify accessible role queries, proper `@testing-library/user-event` interaction, and zero unhandled `act()` warnings.

```typescript
import React, { useState, type ReactElement, type ReactNode } from 'react';
import { render, screen, waitFor, type RenderOptions, type RenderResult } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

// ---------------------------------------------------------------------------
// 1. Component Implementation: AsyncRegistrationForm
// ---------------------------------------------------------------------------
export interface RegistrationPayload {
	readonly email: string;
	readonly username: string;
}

export interface RegistrationService {
	checkEmailAvailable(email: string): Promise<boolean>;
	submitRegistration(payload: RegistrationPayload): Promise<{ success: boolean; id: string }>;
}

export interface FormProps {
	readonly service: RegistrationService;
	readonly onSuccess: (userId: string) => void;
}

export const AsyncRegistrationForm: React.FC<FormProps> = ({ service, onSuccess }) => {
	const [email, setEmail] = useState('');
	const [username, setUsername] = useState('');
	const [isCheckingEmail, setIsCheckingEmail] = useState(false);
	const [emailError, setEmailError] = useState<string | null>(null);
	const [isSubmitting, setIsSubmitting] = useState(false);
	const [formError, setFormError] = useState<string | null>(null);

	const handleEmailBlur = async () => {
		if (!email || !email.includes('@')) {
			setEmailError('Please enter a valid email address.');
			return;
		}

		setIsCheckingEmail(true);
		setEmailError(null);
		try {
			const isAvailable = await service.checkEmailAvailable(email);
			if (!isAvailable) {
				setEmailError('This email is already registered.');
			}
		} catch {
			setEmailError('Unable to verify email availability. Please retry.');
		} finally {
			setIsCheckingEmail(false);
		}
	};

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		if (emailError || isCheckingEmail || isSubmitting) return;

		if (!username.trim()) {
			setFormError('Username is required.');
			return;
		}

		setIsSubmitting(true);
		setFormError(null);
		try {
			const result = await service.submitRegistration({ email, username });
			if (result.success) {
				onSuccess(result.id);
			} else {
				setFormError('Registration failed. Please check your details.');
			}
		} catch {
			setFormError('Network error occurred during registration.');
		} finally {
			setIsSubmitting(false);
		}
	};

	return (
		<form onSubmit={handleSubmit} aria-label="User Registration Form" noValidate>
			{formError && (
				<div role="alert" aria-live="assertive" className="error-banner">
					{formError}
				</div>
			)}

			<div className="form-group">
				<label htmlFor="reg-email">Email Address</label>
				<input
					id="reg-email"
					type="email"
					value={email}
					onChange={(e) => {
						setEmail(e.target.value);
						if (emailError) setEmailError(null);
					}}
					onBlur={handleEmailBlur}
					aria-invalid={emailError !== null}
					aria-describedby={emailError ? 'email-error-msg' : undefined}
					disabled={isSubmitting}
				/>
				{isCheckingEmail && <span role="status">Checking email availability...</span>}
				{emailError && (
					<span id="email-error-msg" role="alert" className="field-error">
						{emailError}
					</span>
				)}
			</div>

			<div className="form-group">
				<label htmlFor="reg-username">Username</label>
				<input
					id="reg-username"
					type="text"
					value={username}
					onChange={(e) => setUsername(e.target.value)}
					disabled={isSubmitting}
				/>
			</div>

			<button type="submit" disabled={isSubmitting || isCheckingEmail}>
				{isSubmitting ? 'Creating Account...' : 'Register'}
			</button>
		</form>
	);
};

// ---------------------------------------------------------------------------
// 2. Custom Render Wrapper with Mock Providers
// ---------------------------------------------------------------------------
export interface CustomRenderOptions extends Omit<RenderOptions, 'wrapper'> {
	readonly initialTheme?: 'light' | 'dark';
}

const AllProviders: React.FC<{ children: ReactNode }> = ({ children }) => {
	return <div data-testid="app-root-provider">{children}</div>;
};

export function renderWithProviders(
	ui: ReactElement,
	options?: CustomRenderOptions
): RenderResult & { user: ReturnType<typeof userEvent.setup> } {
	const user = userEvent.setup();
	const result = render(ui, { wrapper: AllProviders, ...options });
	return { user, ...result };
}

// ---------------------------------------------------------------------------
// 3. Test Suite with Mock Services & Async Assertions
// ---------------------------------------------------------------------------
describe('AsyncRegistrationForm Component', () => {
	let mockService: jest.Mocked<RegistrationService>;
	let mockOnSuccess: jest.Mock;

	beforeEach(() => {
		mockService = {
			checkEmailAvailable: jest.fn(),
			submitRegistration: jest.fn(),
		};
		mockOnSuccess = jest.fn();
	});

	afterEach(() => {
		jest.clearAllMocks();
	});

	test('Happy Path: Validates email, submits successfully and triggers onSuccess callback', async () => {
		mockService.checkEmailAvailable.mockResolvedValue(true);
		mockService.submitRegistration.mockResolvedValue({ success: true, id: 'USR-8821' });

		const { user } = renderWithProviders(
			<AsyncRegistrationForm service={mockService} onSuccess={mockOnSuccess} />
		);

		const emailInput = screen.getByRole('textbox', { name: /email address/i });
		const usernameInput = screen.getByRole('textbox', { name: /username/i });
		const submitButton = screen.getByRole('button', { name: /register/i });

		// Type email and trigger onBlur
		await user.type(emailInput, 'harsh@example.com');
		await user.tab();

		expect(mockService.checkEmailAvailable).toHaveBeenCalledTimes(1);
		expect(mockService.checkEmailAvailable).toHaveBeenCalledWith('harsh@example.com');

		// Fill username
		await user.type(usernameInput, 'harshdave');

		// Submit form
		await user.click(submitButton);

		// Assert loading state
		expect(screen.getByRole('button', { name: /creating account\.\.\./i })).toBeDisabled();

		// Wait for completion
		await waitFor(() => {
			expect(mockService.submitRegistration).toHaveBeenCalledWith({
				email: 'harsh@example.com',
				username: 'harshdave',
			});
			expect(mockOnSuccess).toHaveBeenCalledWith('USR-8821');
		});
	});

	test('Validation Path: Displays error banner when email is already taken', async () => {
		mockService.checkEmailAvailable.mockResolvedValue(false);

		const { user } = renderWithProviders(
			<AsyncRegistrationForm service={mockService} onSuccess={mockOnSuccess} />
		);

		const emailInput = screen.getByRole('textbox', { name: /email address/i });
		await user.type(emailInput, 'taken@example.com');
		await user.tab();

		const errorAlert = await screen.findByRole('alert');
		expect(errorAlert).toHaveTextContent('This email is already registered.');
		expect(emailInput).toHaveAttribute('aria-invalid', 'true');
	});

	test('Error Path: Handles backend network failure gracefully during submission', async () => {
		mockService.checkEmailAvailable.mockResolvedValue(true);
		mockService.submitRegistration.mockRejectedValue(new Error('500 Internal Server Error'));

		const { user } = renderWithProviders(
			<AsyncRegistrationForm service={mockService} onSuccess={mockOnSuccess} />
		);

		await user.type(screen.getByRole('textbox', { name: /email address/i }), 'valid@example.com');
		await user.tab();
		await user.type(screen.getByRole('textbox', { name: /username/i }), 'validuser');

		await user.click(screen.getByRole('button', { name: /register/i }));

		const errorBanner = await screen.findByRole('alert');
		expect(errorBanner).toHaveTextContent('Network error occurred during registration.');
		expect(mockOnSuccess).not.toHaveBeenCalled();
		expect(screen.getByRole('button', { name: /register/i })).toBeEnabled();
	});
});
```

---

### 4.3 System Design: Scalable Frontend Test Architecture with MSW

```mermaid
graph TD
    subgraph TestExecutionTier ["Jest / Vitest Test Execution Tier"]
        UnitTests["Unit Tests (Pure Functions / Hooks)"]
        ComponentTests["Component Integration Tests (RTL)"]
    end

    subgraph NetworkInterceptionTier ["MSW (Mock Service Worker) Boundary"]
        MSWServer["MSW setupServer (Node.js Request Interceptor)"]
        Handlers["Shared API Request Handlers (REST & GraphQL)"]
        Scenarios["Deterministic Scenario Mocks (Success, 401, 500, RateLimit)"]
        MSWServer --> Handlers
        Handlers --> Scenarios
    end

    subgraph AppUnderMock ["Application Code"]
        AxiosFetch["Fetch / Axios API Client"]
        ReactQuery["TanStack Query / RTK Query Cache"]
        ComponentTree["React Component Tree"]
        ComponentTree --> ReactQuery
        ReactQuery --> AxiosFetch
    end

    ComponentTests --> ComponentTree
    AxiosFetch <-->|Node HTTP Interception| MSWServer
```

#### Why MSW (Mock Service Worker) is Preferred Over `jest.mock()`:
1. **Network-Level Fidelity**: MSW intercepts actual HTTP requests at the Node `http`/`https` module layer (via `setupServer`) or browser Service Worker layer. The application code makes real `fetch` calls, ensuring that request headers, serialization, and status code parsers are thoroughly exercised.
2. **Zero Code Smells**: Eliminates fragile `jest.spyOn(api, 'getUser').mockResolvedValue(...)` which leaks implementation details and breaks when refactoring internal helper functions.
3. **Single Source of Mock Truth**: The same mock handlers are shared across Jest unit tests, Storybook component previews, and local development.

---

### 4.4 Real-World Root Cause Analysis: The Dreaded `act(...)` Warning & Unhandled Microtask

#### The Incident Post-Mortem:
- **Symptom**: In American Express payment UI test suites, 40+ unit tests passed green but flooded CI logs with:
  `"Warning: An update to TransactionHistory inside a test was not wrapped in act(...)"`
  On randomized CI runs, 2-3 tests would fail with `TypeError: Cannot read properties of null (reading 'unmount')`.
- **Triage**:
  - Attached Node inspector to Jest: `node --inspect-brk ./node_modules/.bin/jest`.
  - Discovered that the component initiated a secondary telemetry `fetch` inside a `useEffect` that resolved *after* the test function had exited and Jest called `unmount()`.
  - When the async promise finally resolved, its `.then()` callback executed `setTelemetryStatus('SENT')`, modifying a detached React Fiber tree.
- **Root Cause**: The test waited only for the primary UI element (`screen.findByText('Paid')`) and terminated before awaiting the background promise chain, leaving unresolved microtasks on Node's V8 microtask queue.
- **The Fix**:
  1. Utilized an `AbortController` in the component to cancel pending fetch requests on unmount.
  2. In tests, explicitly awaited all pending mock handler resolutions using MSW:
     ```typescript
     useEffect(() => {
         const controller = new AbortController();
         fetchTelemetry({ signal: controller.signal });
         return () => controller.abort();
     }, []);
     ```
- **Outcome**: All `act(...)` warnings completely eradicated across 1,200+ tests; CI pipeline run time stabilized with zero zombie microtask leaks.

---

## 5. Common Anti-Patterns & Interviewer Traps

```typescript
// ❌ Anti-Pattern 1: Testing Implementation Details (Props / State)
const wrapper = shallow(<UserCard user={user} />);
expect(wrapper.state('isOpen')).toBe(true); // TRAP: Shallow rendering is dead; tests break on internal refactoring.
// FIX: Assert on user-visible DOM output via RTL
expect(screen.getByRole('dialog', { name: /user profile/i })).toBeVisible();

// ❌ Anti-Pattern 2: Using queryBy* for Assertions that should exist
const submitBtn = screen.queryByRole('button', { name: /submit/i });
expect(submitBtn).toBeInTheDocument(); // TRAP: If button is missing, queryBy returns null and gives a vague error message.
// FIX: Use getByRole for immediate helpful stack trace and DOM dump
expect(screen.getByRole('button', { name: /submit/i })).toBeInTheDocument();

// ❌ Anti-Pattern 3: Using fireEvent instead of user-event
fireEvent.change(input, { target: { value: 'test' } }); // TRAP: Skips focus, keyDown, beforeInput, keyUp events.
// FIX: Always use @testing-library/user-event
await user.type(input, 'test');

// ❌ Anti-Pattern 4: Wrapper nesting without cleanup
// TRAP: Calling cleanup() manually in test bodies.
// FIX: RTL automatically calls cleanup() in afterEach; avoid manual invocations unless testing custom lifecycle hooks.
```

---

## 6. Resume Talking Points (STAR Method)

### 📌 American Express (Mission-Critical Payment & Rewards Component Suites)
- **Situation**: The core checkout and cardholder reward redemption components had 45% code coverage and suffered from frequent production regressions during monthly release cycles. Existing Enzyme tests were tightly coupled to component state.
- **Task**: Lead the migration from Enzyme to Jest + React Testing Library across 80+ enterprise UI modules, achieve $>90\%$ branch coverage, and eliminate test flakiness in CI.
- **Action**: Architected a standardized test harness (`renderWithProviders`) embedding Redux Toolkit, i18n localization, and MSW network mocking. Authored strict lint rules enforcing `getByRole` accessible queries and banning `fireEvent`. Built custom async test utilities to test multi-tier reward calculations and network timeouts.
- **Result**: Boosted test coverage to 94.2%, reduced regression bug escapes to production to zero over 4 consecutive quarters, and cut CI test execution time by 40% via parallelized Jest worker threads.

---

## 7. 5-Minute Rapid Refresher (Pre-Interview Cheatsheet)

- **Philosophy**: Test component behavior from the end-user's perspective, not internal state or private functions.
- **jsdom Limits**: Pure JavaScript DOM emulator; no layout calculations (`getBoundingClientRect` returns 0), no CSS cascades, no real rendering.
- **Query Hierarchy**: `getByRole` $\rightarrow$ `getByLabelText` $\rightarrow$ `getByPlaceholderText` $\rightarrow$ `getByText` $\rightarrow$ `getByTestId` (last resort).
- **`getBy` vs `queryBy` vs `findBy`**:
  - `getBy`: Synchronous, throws error if missing or multiple found.
  - `queryBy`: Synchronous, returns `null` if missing (use for `.not.toBeInTheDocument()`).
  - `findBy`: Asynchronous (`waitFor`), returns `Promise<Element>`.
- **`user-event` vs `fireEvent`**: `user-event` dispatches the entire lifecycle of browser events (hover, focus, keydown, keyup, change); `fireEvent` dispatches isolated synthetic events.
- **`act(...)` Rule**: Ensures all React state updates, Fiber reconciliations, and `useEffect` hooks are flushed before executing assertions.
- **Mocking**: Use MSW (Mock Service Worker) for API mocking at the network boundary rather than brittle `jest.mock()` on component files.
