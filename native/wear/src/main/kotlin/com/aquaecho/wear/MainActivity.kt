package com.aquaecho.wear

import android.Manifest
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.wear.compose.foundation.lazy.ScalingLazyColumn
import androidx.wear.compose.foundation.lazy.ScalingLazyListScope
import androidx.wear.compose.foundation.lazy.rememberScalingLazyListState
import androidx.wear.compose.material3.AppScaffold
import androidx.wear.compose.material3.Button
import androidx.wear.compose.material3.ColorScheme
import androidx.wear.compose.material3.MaterialTheme
import androidx.wear.compose.material3.OutlinedButton
import androidx.wear.compose.material3.ScreenScaffold
import androidx.wear.compose.material3.SwipeToDismissBox
import androidx.wear.compose.material3.SwitchButton
import androidx.wear.compose.material3.Text
import com.aquaecho.motion.ApiException
import com.aquaecho.motion.Cue
import com.aquaecho.motion.PoolSize
import com.aquaecho.motion.WatchAccount
import com.aquaecho.motion.style
import kotlinx.coroutines.withTimeoutOrNull

private val Signal = Color(0xFFFFD400)
/** Yellow with black text: 14 to 1 contrast. */
private val Colors = ColorScheme(primary = Signal, onPrimary = Color.Black, background = Color.Black, onBackground = Color.White, onSurface = Color.White, onSurfaceVariant = Color.White)
private const val HOLD_MS = 1500L

class MainActivity : ComponentActivity() {
    private val model get() = (application as AquaApp).model

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent { MaterialTheme(colorScheme = Colors) { AppScaffold { App(model) } } }
    }

    override fun onStart() {
        super.onStart()
        if (model.ui.value.phase == Phase.Ready) model.refresh()
    }
}

private enum class Page { HOME, SAFETY, POOL, PRACTISE, ACCOUNT, CODE }

@Composable private fun App(model: WatchModel) {
    val ui by model.ui.collectAsState()
    when (val phase = ui.phase) {
        Phase.Ready -> Pages(model, ui)
        is Phase.Countdown -> CountdownScreen(phase.left, model::cancel)
        Phase.Swimming -> SwimmingScreen(ui, model::finish)
        Phase.Saving -> Page { item { Body("Saving") } }
        is Phase.Done -> Page {
            item { Body(phase.message, Modifier.semantics { liveRegion = LiveRegionMode.Polite }, FontWeight.Bold) }
            item { Main("Done", model::dismiss) }
        }
    }
}

@Composable private fun Pages(model: WatchModel, ui: Ui) {
    var page by rememberSaveable { mutableStateOf(Page.HOME) }
    val back = { page = if (page == Page.CODE) Page.ACCOUNT else Page.HOME }
    if (page == Page.HOME) return Home(model, ui) { page = it }
    BackHandler(onBack = back)
    SwipeToDismissBox(onDismissed = back) { isBackground ->
        if (isBackground) Box(Modifier.background(Color.Black)) else when (page) {
            Page.SAFETY -> Page {
                item { Title("Before you swim") }
                item { Body("AquaEcho does not detect walls, lane ropes or other swimmers. Swim with your tapper, coach or lifeguard as usual.", weight = FontWeight.Bold) }
                item { Body("Guidance has not been tested in a pool yet, so treat it as an experiment.") }
                item { StartButton("I understand", model) { model.understood = true; page = Page.HOME } }
            }
            Page.POOL -> PoolPage(ui.pool) { model.choosePool(it); page = Page.HOME }
            Page.PRACTISE -> Page {
                item { Title("Cues") }
                Cue.entries.forEach { cue ->
                    item { Other(cue.style.label) { model.practise(cue) } }
                    item { Body(cue.style.meaning) }
                }
            }
            Page.ACCOUNT -> AccountPage(model, ui) { page = Page.CODE }
            Page.CODE -> CodePage(model, ui)
            Page.HOME -> Unit
        }
    }
}

@Composable private fun Home(model: WatchModel, ui: Ui, go: (Page) -> Unit) = Page {
    item { if (model.understood) StartButton("Start swim", model) {} else Main("Start swim") { go(Page.SAFETY) } }
    ui.notice?.let { item { Body(it, Modifier.semantics { liveRegion = LiveRegionMode.Polite }, FontWeight.Bold) } }
    if (!ui.cues.vibration) item { Body("Vibration is off in your settings, so this watch gives no vibration cues.", weight = FontWeight.Bold) }
    item { Other("Pool: ${ui.pool.name}") { go(Page.POOL) } }
    item { Other("Practise the cues") { go(Page.PRACTISE) } }
    item { SwitchButton(ui.record, model::setRecord, Modifier.fillMaxWidth(), secondaryLabel = { Text("Sent to your phone only") }) { Text("Record motion for testing") } }
    item { Other("Your account") { go(Page.ACCOUNT) } }
    if (ui.waiting > 0) item { Body("${ui.waiting} ${if (ui.waiting == 1) "swim" else "swims"} waiting to upload") }
}

/** Asks to show the swim on the watch face. Guidance starts whatever the answer. */
@Composable private fun StartButton(label: String, model: WatchModel, before: () -> Unit) {
    val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { model.start() }
    Main(label) {
        before()
        if (Build.VERSION.SDK_INT >= 33) ask.launch(Manifest.permission.POST_NOTIFICATIONS) else model.start()
    }
}

@Composable private fun CountdownScreen(left: Int, onCancel: () -> Unit) {
    // Read out only now and then, so the numbers do not talk over each other.
    val spoken = if (left > 5) 10 else left
    BackHandler(onBack = onCancel)
    Page {
        item { Text("$left", Modifier.clearAndSetSemantics { contentDescription = "Starting in $spoken"; liveRegion = LiveRegionMode.Assertive }, fontSize = 72.sp, fontWeight = FontWeight.Black) }
        item { Other("Cancel", onCancel) }
    }
}

@Composable private fun SwimmingScreen(ui: Ui, onFinish: () -> Unit) {
    var asking by remember { mutableStateOf(false) }
    BackHandler {} // Only the finish button ends a swim.
    Page {
        if (asking) {
            item { Title("Finish this swim?") }
            item { Main("Finish swim", onFinish) }
            item { Other("Keep swimming") { asking = false } }
        } else {
            item { Text("${ui.lengths}", Modifier.clearAndSetSemantics { contentDescription = "${ui.lengths} ${if (ui.lengths == 1) "length" else "lengths"}" }, fontSize = 72.sp, fontWeight = FontWeight.Black) }
            ui.notice?.let { item { Body(it, weight = FontWeight.Bold) } }
            item { Body(ui.lastCue?.let { "Last cue: ${it.style.label}" } ?: "No cues yet") }
            item { HoldButton("Hold to finish", "Finish swim", onHold = onFinish, onAccessibleClick = { asking = true }) }
        }
    }
}

/** Water taps the screen, so a tap is not enough. Screen readers cannot hold, so they get a question instead. */
@Composable private fun HoldButton(text: String, label: String, onHold: () -> Unit, onAccessibleClick: () -> Unit) {
    var held by remember { mutableStateOf(false) }
    val shape = RoundedCornerShape(26.dp)
    Box(
        Modifier.fillMaxWidth().heightIn(min = 64.dp).background(if (held) Color.Black else Signal, shape).border(3.dp, Signal, shape)
            .pointerInput(Unit) {
                detectTapGestures(onPress = {
                    held = true
                    val let = withTimeoutOrNull(HOLD_MS) { tryAwaitRelease(); true }
                    held = false
                    if (let == null) onHold()
                })
            }
            .clearAndSetSemantics { contentDescription = label; role = Role.Button; onClick { onAccessibleClick(); true } },
        contentAlignment = Alignment.Center,
    ) { Text(text, color = if (held) Signal else Color.Black, fontWeight = FontWeight.Black, fontSize = 18.sp) }
}

private val UsualPools = listOf(PoolSize(25.0, "metres"), PoolSize(50.0, "metres"), PoolSize(25.0, "yards"))
private val PoolSize.name get() = "${if (length % 1 == 0.0) length.toInt() else length} $units"

@Composable private fun PoolPage(now: PoolSize, choose: (PoolSize) -> Unit) = Page {
    item { Title("Pool length") }
    (if (now in UsualPools) UsualPools else listOf(now) + UsualPools).forEach { p ->
        item {
            val modifier = Modifier.fillMaxWidth().semantics { selected = p == now }
            if (p == now) Button({ choose(p) }, modifier) { Text(p.name) } else OutlinedButton({ choose(p) }, modifier) { Text(p.name) }
        }
    }
}

@Composable private fun AccountPage(model: WatchModel, ui: Ui, showCode: () -> Unit) {
    var asking by remember { mutableStateOf(false) }
    Page {
        item { Title("Account") }
        when (val a = ui.account) {
            is WatchAccount.State.Paired -> item { Body("Paired with ${a.swimmer.displayName}", weight = FontWeight.Bold) }
            WatchAccount.State.Waiting -> item { Body("Paired. Your settings arrive when the watch is online.") }
            WatchAccount.State.Unpaired -> if (model.canPair) {
                item { Body("In the AquaEcho phone app, open Settings and choose Connect my watch. Or use a code.") }
                item { Main("Show a code", showCode) }
            } else item { Body("This test build has no server address, so it cannot pair. Swims stay on the watch.") }
        }
        if (ui.account != WatchAccount.State.Unpaired) {
            if (asking) {
                item { Body("Swims still waiting stay on the watch until the same person pairs again. Also remove the watch in your account on the phone or website.") }
                item { Main("Unpair this watch") { asking = false; model.unpair() } }
                item { Other("Keep it paired") { asking = false } }
            } else item { Other("Unpair") { asking = true } }
        }
    }
}

@Composable private fun CodePage(model: WatchModel, ui: Ui) {
    var code by remember { mutableStateOf<String?>(null) }
    var problem by remember { mutableStateOf<String?>(null) }
    var attempt by remember { mutableIntStateOf(0) }
    LaunchedEffect(attempt) {
        code = null
        problem = null
        try { model.pair { code = it } } catch (e: ApiException.Refused) { problem = e.message } catch (_: ApiException) { problem = "Could not reach AquaEcho. Check the watch is online." }
    }
    Page {
        if (ui.account != WatchAccount.State.Unpaired) item { Title("Paired.") }
        else if (problem != null) {
            item { Body(problem!!, weight = FontWeight.Bold) }
            item { Main("Get a new code") { attempt++ } }
        } else if (code != null) {
            // Spaced out, so a screen reader says each letter.
            item { Text(code!!.chunked(4).joinToString(" "), Modifier.semantics { contentDescription = code!!.toList().joinToString(" ") }, fontSize = 26.sp, fontWeight = FontWeight.Black, maxLines = 1) }
            item { Body("Enter this in AquaEcho on your phone or the website, under Settings, Watches. Keep this screen open.") }
        } else item { Body("Getting a code") }
    }
}

@Composable private fun Page(content: ScalingLazyListScope.() -> Unit) {
    val list = rememberScalingLazyListState(initialCenterItemIndex = 0)
    ScreenScaffold(scrollState = list) { padding -> ScalingLazyColumn(Modifier.fillMaxWidth(), list, contentPadding = padding, content = content) }
}
@Composable private fun Title(text: String) = Text(text, Modifier.semantics { heading() }, fontWeight = FontWeight.Black, fontSize = 18.sp, textAlign = TextAlign.Center)
@Composable private fun Body(text: String, modifier: Modifier = Modifier, weight: FontWeight = FontWeight.Normal) =
    Text(text, modifier.fillMaxWidth(), fontWeight = weight, fontSize = 16.sp, textAlign = TextAlign.Center)
@Composable private fun Main(label: String, onClick: () -> Unit) =
    Button(onClick, Modifier.fillMaxWidth().heightIn(min = 60.dp)) { Text(label, Modifier.fillMaxWidth(), fontWeight = FontWeight.Black, fontSize = 18.sp, textAlign = TextAlign.Center) }
@Composable private fun Other(label: String, onClick: () -> Unit) =
    OutlinedButton(onClick, Modifier.fillMaxWidth()) { Text(label, Modifier.fillMaxWidth(), fontWeight = FontWeight.Bold, textAlign = TextAlign.Center) }
