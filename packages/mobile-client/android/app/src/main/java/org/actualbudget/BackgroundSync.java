package org.actualbudget;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.util.Log;
import org.json.JSONObject;

// Syncs the budget that was open last while the app is in the background,
// so it is up to date when opened. The backend runs outside the web view
// (see BackendRuntime), which is what makes this possible: it needs no
// screen.
//
// Android decides when the job runs: about once an hour while the device
// has a network connection, less often for an app that is rarely used.
public class BackgroundSync extends JobService {

    private static final int JOB_ID = 1;
    private static final long INTERVAL = 60 * 60 * 1000;

    // Asks for the job, which then keeps repeating until the device
    // restarts. Asking again changes nothing.
    static void schedule(Context context) {
        JobScheduler scheduler = context.getSystemService(JobScheduler.class);
        if (scheduler == null || scheduler.getPendingJob(JOB_ID) != null) {
            return;
        }
        scheduler.schedule(
            new JobInfo.Builder(JOB_ID, new ComponentName(context, BackgroundSync.class))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setPeriodic(INTERVAL)
                .build());
    }

    @Override
    public boolean onStartJob(JobParameters parameters) {
        if (!BackendPlugin.start(this)) {
            return false;
        }
        BackendRuntime.shared.request("sync-last-budget", (value, error) -> {
            String status = value instanceof JSONObject ? ((JSONObject) value).optString("status") : null;
            Log.i(BackendRuntime.TAG, "background sync: " + (error == null ? status : error));
            // A sync that failed is picked up by the next one
            jobFinished(parameters, false);
        });
        return true;
    }

    // Out of time. A sync cut short is picked up by the next one.
    @Override
    public boolean onStopJob(JobParameters parameters) {
        return false;
    }
}
