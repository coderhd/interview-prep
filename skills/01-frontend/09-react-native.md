# React Native Deep Dive: New Architecture (Fabric, TurboModules, JSI) & Mobile Engineering

> **Domain**: Frontend & Mobile Architecture (`skills/01-frontend/`)  
> **Priority Tier**: `Tier 3` (Mobile & Hybrid Architecture)  
> **Target Roles**: Senior Mobile Engineer, Senior Frontend / Mobile Hybrid Engineer, Mobile UI Architect  
> **Resume Alignment**: *VahanSaathi* (AI Automotive Mobile Assistant & OBD-II Diagnostics), *DIYPC* (Mobile Hardware Customizer & Cart Sync)

---

## 1. Header Metadata & Executive Summary

| Attribute | Specification |
| :--- | :--- |
| **Core Abstraction** | JavaScript Interface (JSI), Fabric Renderer, TurboModules, Hermes Bytecode Engine |
| **Target Seniority** | Senior (L5) $\rightarrow$ Staff (L6) |
| **Runtime Environment** | Hermes Engine AOT Bytecode, iOS (Objective-C/Swift), Android (NDK/C++/Java/Kotlin) |
| **Key Directives** | Bridgeless direct C++ memory pointers, UI-thread worklet execution, sub-300ms TTI |

The React Native **New Architecture** fundamentally eliminates the legacy asynchronous JSON serialization bridge in favor of **JavaScript Interface (JSI)**—a lightweight C++ abstraction that exposes native platform objects directly to JavaScript as host objects. Paired with the **Fabric Renderer** (C++ cross-platform rendering engine) and the **Hermes AOT bytecode VM**, React Native delivers near-native performance, synchronous layout measuring, and thread-safe concurrent UI updates.

---

## 2. Mental Model & Internal Architecture

### 2.1 The Architectural Paradigm Shift: Old vs New Architecture

```mermaid
graph TD
    subgraph LegacyBridgeArch ["Legacy Architecture (Pre-0.68)"]
        OldJS["JS Thread (V8 / JSC)"]
        Bridge["Async JSON Serializing Bridge<br/>(Serialization Bottleneck)"]
        OldNative["Native Main Thread (iOS/Android)"]
        OldJS <-->|Asynchronous JSON Batches| Bridge
        Bridge <--> OldNative
    end

    subgraph NewArch ["The New Architecture (Bridgeless)"]
        NewJS["JS Thread (Hermes VM)"]
        JSI["JavaScript Interface (JSI C++ Layer)"]
        Fabric["Fabric Renderer (C++ Core)"]
        TurboMod["TurboModules (Lazy Native Modules)"]
        Yoga["Yoga Layout Engine (C++)"]
        NativeUI["Native OS View Hierarchy (UIView / Android.view)"]

        NewJS <-->|Direct C++ Memory Access| JSI
        JSI <--> Fabric
        JSI <--> TurboMod
        Fabric <--> Yoga
        Fabric <--> NativeUI
    end

    classDef old fill:#ffebee,stroke:#c62828,stroke-width:2px;
    classDef newArch fill:#e8f5e9,stroke:#2e7d32,stroke-width:2px;
    class LegacyBridgeArch old;
    class NewArch newArch;
```

#### Core Inventions:
1. **JavaScript Interface (JSI)**: Allows JavaScript to hold direct references to C++ Host Objects and call methods synchronously without JSON string encoding/decoding.
2. **Fabric Renderer**: The new rendering system written in C++. It enables React to invoke layout calculations on the Shadow thread or UI thread synchronously, eliminating the white-screen flash during fast scrolling.
3. **TurboModules**: Replaces eager native module loading with **lazy JSI-based registration**. Native modules are compiled and instantiated only when explicitly invoked in JavaScript.
4. **Hermes Engine**: A mobile-optimized JS engine featuring **Ahead-Of-Time (AOT) bytecode compilation**, compact garbage collection, and fast startup times.

### 2.2 Threading & Execution Lifecycle

```mermaid
sequenceDiagram
    autonumber
    participant UIThread as Main / UI Thread (Native OS)
    participant ShadowThread as Shadow Thread (Yoga C++ Flexbox)
    participant JSThread as JS Thread (Hermes VM)

    UIThread->>JSThread: Touch / Gesture Event dispatched directly via JSI
    JSThread->>JSThread: React Fiber Render Phase (WIP Tree)
    JSThread->>ShadowThread: Fabric clones immutable Shadow Node Tree (C++)
    ShadowThread->>ShadowThread: Yoga computes Flexbox layout (Dimensions, Offsets)
    ShadowThread->>UIThread: Atomically mounts native views (UIView / Android.view)
    Note over UIThread: 0 Bridge Drops | 120 FPS Synchronous Updates
```

---

## 3. Production Decisions & Trade-Offs

### 3.1 Mobile Architecture Comparison

| Metric | React Native (New Arch) | Flutter (Dart / Impeller) | Native (Swift / Kotlin) | Progressive Web App (PWA) |
| :--- | :--- | :--- | :--- | :--- |
| **Rendering Engine** | Native OS View Hierarchy | Custom Canvas (Impeller Skia) | Native OS View Hierarchy | Browser WebView |
| **Startup Time (TTI)** | Fast ($<300\text{ms}$ with Hermes) | Fast ($<250\text{ms}$) | Instant ($<100\text{ms}$) | Medium ($500\text{ms}-1.5\text{s}$) |
| **Code Sharing** | High (~90% Web/Mobile TS) | Medium (Dart only) | Zero (Isolated Swift/Kotlin) | 100% |
| **Native API Access** | Direct via JSI / TurboModules | MethodChannels / FFI | Direct Native Access | Restricted Browser APIs |

---

## 4. Senior & Staff Interview Scenarios

### 4.1 Deep Conceptual Q&A

#### Q1: Why did the legacy asynchronous JSON Bridge fail under high-frequency gesture interactions, and how does JSI resolve this?
> **Staff-Level Answer**:
> In the legacy architecture, every touch event, scroll offset, and state update had to be serialized into a JSON string, sent over a C++ message queue, deserialized on the target thread, and executed asynchronously.
> When a user scrolled or dragged an element at 120Hz:
> 1. The bridge queue became saturated with hundreds of serialized JSON packets.
> 2. Because communication was strictly asynchronous, the UI thread could not wait for the JS thread to calculate the next frame, leading to **frame drops and blank white areas** on scroll lists.
> 
> **JSI Resolution**: JSI exposes native C++ memory pointers directly to JavaScript. High-frequency gesture handlers execute inside lightweight **Reanimated Worklets** running directly on the native UI thread, completely bypassing the JS event loop.

#### Q2: How does Ahead-Of-Time (AOT) bytecode compilation in Hermes optimize mobile Time-to-Interactive (TTI)?
> **Staff-Level Answer**:
> Traditional JavaScript engines (V8, JavaScriptCore) parse raw JS source code into AST and compile it to bytecode at runtime on the device during cold app launch, consuming substantial CPU and memory.
> 
> Hermes moves parsing and bytecode compilation to **build time** (inside Gradle / Xcode build steps):
> 1. The mobile binary (`.apk` or `.ipa`) packages pre-compiled `.hbc` bytecode files.
> 2. On app launch, Hermes maps the bytecode file directly into memory using `mmap()` without parsing or JIT compilation overhead.
> 3. This reduces startup latency by over 50%, slashes memory footprint, and prevents runtime JIT memory spikes.

---

### 4.2 Live Coding Challenge: High-Performance Mobile Infinite List with Reanimated Worklets

**Requirements**:
- Implement a type-safe mobile infinite list item with native gesture-driven swipe-to-delete.
- Execute drag transitions entirely on the UI thread via `react-native-reanimated` worklets.
- Support memory-safe recycling and dynamic height calculations in strict TypeScript.

```typescript
import React from 'react';
import { StyleSheet, View, Text, Dimensions, Pressable } from 'react-native';
import {
	PanGestureHandler,
	PanGestureHandlerGestureEvent,
	PanGestureHandlerProps
} from 'react-native-gesture-handler';
import Animated, {
	useAnimatedGestureHandler,
	useAnimatedStyle,
	useSharedValue,
	withSpring,
	withTiming,
	runOnJS
} from 'react-native-reanimated';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const SWIPE_THRESHOLD = -SCREEN_WIDTH * 0.3;

export interface ListItemData {
	id: string;
	title: string;
	subtitle: string;
	timestamp: string;
}

export interface SwipeableListItemProps {
	item: ListItemData;
	onDelete: (id: string) => void;
	onPress?: (item: ListItemData) => void;
}

type GestureContext = {
	startX: number;
};

export const SwipeableListItem: React.FC<SwipeableListItemProps> = ({
	item,
	onDelete,
	onPress
}) => {
	const translateX = useSharedValue(0);
	const itemHeight = useSharedValue(70);
	const opacity = useSharedValue(1);

	const panGesture = useAnimatedGestureHandler<PanGestureHandlerGestureEvent, GestureContext>({
		onStart: (_, context) => {
			context.startX = translateX.value;
		},
		onActive: (event, context) => {
			// Allow swiping left only
			const nextX = context.startX + event.translationX;
			translateX.value = Math.min(0, nextX);
		},
		onEnd: () => {
			const shouldDismiss = translateX.value < SWIPE_THRESHOLD;
			if (shouldDismiss) {
				translateX.value = withTiming(-SCREEN_WIDTH, { duration: 200 });
				itemHeight.value = withTiming(0, { duration: 200 }, (isFinished) => {
					if (isFinished) {
						runOnJS(onDelete)(item.id);
					}
				});
				opacity.value = withTiming(0, { duration: 200 });
			} else {
				translateX.value = withSpring(0, { damping: 20, stiffness: 200 });
			}
		}
	});

	const rStyle = useAnimatedStyle(() => ({
		transform: [{ translateX: translateX.value }]
	}));

	const rContainerStyle = useAnimatedStyle(() => ({
		height: itemHeight.value,
		opacity: opacity.value
	}));

	return (
		<Animated.View style={[styles.container, rContainerStyle]}>
			<View style={styles.deleteBackground}>
				<Text style={styles.deleteText}>Delete</Text>
			</View>

			<PanGestureHandler onGestureEvent={panGesture}>
				<Animated.View style={[styles.contentCard, rStyle]}>
					<Pressable
						style={styles.pressable}
						onPress={() => onPress && onPress(item)}
					>
						<View>
							<Text style={styles.titleText}>{item.title}</Text>
							<Text style={styles.subtitleText}>{item.subtitle}</Text>
						</View>
						<Text style={styles.timeText}>{item.timestamp}</Text>
					</Pressable>
				</Animated.View>
			</PanGestureHandler>
		</Animated.View>
	);
};

const styles = StyleSheet.create({
	container: {
		width: '100%',
		marginVertical: 4,
		overflow: 'hidden'
	},
	deleteBackground: {
		...StyleSheet.absoluteFillObject,
		backgroundColor: '#ef4444',
		justifyContent: 'center',
		alignItems: 'flex-end',
		paddingRight: 24,
		borderRadius: 12
	},
	deleteText: {
		color: '#ffffff',
		fontWeight: '700',
		fontSize: 14
	},
	contentCard: {
		flex: 1,
		backgroundColor: '#ffffff',
		borderRadius: 12,
		paddingHorizontal: 16,
		justifyContent: 'center',
		shadowColor: '#000',
		shadowOffset: { width: 0, height: 1 },
		shadowOpacity: 0.1,
		shadowRadius: 2,
		elevation: 2
	},
	pressable: {
		flexDirection: 'row',
		justifyContent: 'space-between',
		alignItems: 'center'
	},
	titleText: {
		fontSize: 16,
		fontWeight: '600',
		color: '#0f172a'
	},
	subtitleText: {
		fontSize: 13,
		color: '#64748b',
		marginTop: 2
	},
	timeText: {
		fontSize: 12,
		color: '#94a3b8'
	}
});
```

---

### 4.3 System Design: Offline-First Mobile Diagnostic Assistant (VahanSaathi)

**Scenario**: VahanSaathi operates inside moving vehicles where cellular connectivity is intermittent. The mobile app connects via Bluetooth Low Energy (BLE) to an OBD-II scanner, streams diagnostic trouble codes (DTCs), queries an on-device AI knowledge base, and syncs with cloud endpoints upon network reconnection.

```mermaid
graph TD
    subgraph VehicleEnvironment ["Vehicle & Hardware Layer"]
        OBD["OBD-II Hardware Scanner"]
    end

    subgraph NativeMobileApp ["VahanSaathi React Native App (New Architecture)"]
        subgraph JSI_Layer ["C++ JSI & TurboModules"]
            BLEModule["TurboModule BLE Adapter (Direct C++ CoreBluetooth / Android BLE)"]
            SQLiteEngine["WatermelonDB / SQLite Engine (Local Sync Store)"]
        end

        subgraph JS_Hermes ["Hermes JS Runtime"]
            DiagnosticsState["Zustand Vehicle State Store"]
            SyncWorker["Background Network Sync Manager"]
            LLMCache["Cached Diagnostic Embeddings"]
        end
    end

    subgraph CloudCloud ["Cloud Telemetry Backend"]
        CloudAPI["VahanSaathi Diagnostic Cloud (PostgreSQL / LLM)"]
    end

    OBD -->|BLE Serial Stream (100Hz)| BLEModule
    BLEModule -->|Synchronous JSI Ingestion| DiagnosticsState
    DiagnosticsState --> SQLiteEngine
    SyncWorker <-->|HTTP/2 Sync (when online)| CloudAPI
    SQLiteEngine <--> SyncWorker
```

---

### 4.4 Real-World Root Cause Analysis: Fast Scroll UI Thread Freezing

#### The Incident Post-Mortem:
- **Symptom**: In DIYPC's mobile catalog, rapid scrolling down a 2,000-component hardware list caused total UI freezing, dropping frame rates to $<12\text{fps}$ and crashing with Out-of-Memory on Android.
- **Triage**:
  - `renderItem` rendered un-memoized full-resolution JPEG product images ($4000 \times 3000\text{px}$) loaded directly into standard `<Image />` components.
  - Each image decoded into raw uncompressed bitmap buffers in native RAM (~48MB per image).
- **The Fix**:
  1. Replaced `<Image />` with `expo-image` / `react-native-fast-image` with explicit hardware downsampling: `resizeMode="cover"` and max cache bounds.
  2. Switched from legacy `FlatList` to Shopify's `FlashList` (built on view recycling).
- **Outcome**: Memory usage dropped from $1.4\text{GB}$ to $82\text{MB}$; sustained steady 60fps scrolling across low-end Android devices.

---

## 5. Common Anti-Patterns & Interviewer Traps

```
❌ Anti-Pattern 1: Anonymous Inline Functions in FlatList
<FlatList data={items} renderItem={({ item }) => <Card item={item} onPress={() => open(item.id)} />} />
// TRAP: Creates a new function instance on EVERY list re-render, breaking memoization on every item.
// FIX: Extract renderItem and keyExtractor outside the component using useCallback.

❌ Anti-Pattern 2: Bridge State Updates on Scroll Events
<ScrollView onScroll={(e) => setScrollY(e.nativeEvent.contentOffset.y)} />
// TRAP: Crosses the bridge 60 times/sec, saturating the JS queue and causing massive frame drop.
// FIX: Use Reanimated useAnimatedScrollHandler with useSharedValue on the UI thread.

❌ Anti-Pattern 3: Massive Raw Image Bitmaps
<Image source={{ uri: largeImageUrl }} />
// TRAP: Decodes multi-megabyte bitmaps into native heap memory, triggering immediate OOM crashes.
// FIX: Downsample images at CDN level and use cached image components with native memory limits.
```

---

## 6. Resume Talking Points (STAR Method)

### 📌 VahanSaathi (AI Automotive Mobile Assistant & Telemetry)
- **Situation**: Reading real-time vehicle OBD-II telemetry over Bluetooth and rendering streaming diagnostic charts dropped frame rates to $<20\text{fps}$ when using the legacy React Native bridge.
- **Task**: Modernize the mobile application to support high-frequency sensor streams and sub-second diagnostic AI interactions.
- **Action**: Upgraded the codebase to the React Native New Architecture with Hermes AOT compilation and custom C++ JSI TurboModules for direct BLE communication. Implemented UI-thread gesture animations via Reanimated worklets and an offline-first SQLite database.
- **Result**: Maintained a steady 60fps across live vehicle telemetry streaming, reduced app startup time from $1.8\text{s}$ to $280\text{ms}$, and supported reliable offline diagnostics across 10,000+ vehicle scans.

---

## 7. 5-Minute Rapid Refresher (Pre-Interview Cheatsheet)

- **JSI (JavaScript Interface)**: C++ layer allowing Hermes to invoke native methods and access memory pointers synchronously without JSON serialization.
- **Fabric Renderer**: Modern C++ cross-platform rendering engine providing thread-safe, immutable tree cloning and synchronous layout measurements via Yoga.
- **TurboModules**: Lazy-loaded native module system initialized only when invoked.
- **Hermes Bytecode**: Ahead-of-Time compiled bytecode (`.hbc`) packaged inside the binary, eliminating mobile runtime parsing overhead.
- **Worklets**: Small JavaScript functions executed directly on the native UI thread by Reanimated, guaranteeing 60/120fps gesture animations.
