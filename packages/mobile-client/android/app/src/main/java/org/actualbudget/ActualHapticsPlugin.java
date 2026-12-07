package org.actualbudget;

import androidx.core.view.HapticFeedbackConstantsCompat;
import androidx.core.view.ViewCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "ActualHaptics")
public class ActualHapticsPlugin extends Plugin {
    @PluginMethod
    public void keyPress(PluginCall call) {
        performFeedback(call, HapticFeedbackConstantsCompat.KEYBOARD_PRESS);
    }

    @PluginMethod
    public void thresholdCrossed(PluginCall call) {
        performFeedback(call, HapticFeedbackConstantsCompat.GESTURE_THRESHOLD_ACTIVATE);
    }

    @PluginMethod
    public void thresholdDeactivated(PluginCall call) {
        performFeedback(call, HapticFeedbackConstantsCompat.GESTURE_THRESHOLD_DEACTIVATE);
    }

    private void performFeedback(PluginCall call, int feedbackConstant) {
        getActivity().runOnUiThread(() -> {
            try {
                ViewCompat.performHapticFeedback(getBridge().getWebView(), feedbackConstant);
                call.resolve();
            } catch (Exception exception) {
                call.reject("Haptic feedback unavailable", exception);
            }
        });
    }
}
