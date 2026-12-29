package org.actualbudget;

import android.credentials.GetCredentialException;
import android.credentials.GetCredentialRequest;
import android.credentials.GetCredentialResponse;
import android.graphics.Matrix;
import android.graphics.Rect;
import android.os.Build;
import android.os.Bundle;
import android.os.LocaleList;
import android.os.OutcomeReceiver;
import android.view.ViewStructure;
import android.view.autofill.AutofillId;
import android.view.autofill.AutofillValue;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.annotation.RequiresApi;

/**
 * Forwards everything to the wrapped ViewStructure except the web domain, on
 * this node and on every child it creates. The domain can't be removed after
 * the fact: ViewStructure#setWebDomain(null) is ignored by the framework.
 */
@RequiresApi(Build.VERSION_CODES.O)
class DomainlessViewStructure extends ViewStructure {

    private final ViewStructure delegate;

    DomainlessViewStructure(ViewStructure delegate) {
        this.delegate = delegate;
    }

    @Override
    public void setWebDomain(@Nullable String domain) {}

    @Override
    public ViewStructure newChild(int index) {
        return new DomainlessViewStructure(delegate.newChild(index));
    }

    @Override
    public ViewStructure asyncNewChild(int index) {
        return new DomainlessViewStructure(delegate.asyncNewChild(index));
    }

    @Override
    public void setId(int id, String packageName, String typeName, String entryName) {
        delegate.setId(id, packageName, typeName, entryName);
    }

    @Override
    public void setDimens(int left, int top, int scrollX, int scrollY, int width, int height) {
        delegate.setDimens(left, top, scrollX, scrollY, width, height);
    }

    @Override
    public void setTransformation(Matrix matrix) {
        delegate.setTransformation(matrix);
    }

    @Override
    public void setElevation(float elevation) {
        delegate.setElevation(elevation);
    }

    @Override
    public void setAlpha(float alpha) {
        delegate.setAlpha(alpha);
    }

    @Override
    public void setVisibility(int visibility) {
        delegate.setVisibility(visibility);
    }

    @Override
    public void setEnabled(boolean state) {
        delegate.setEnabled(state);
    }

    @Override
    public void setClickable(boolean state) {
        delegate.setClickable(state);
    }

    @Override
    public void setLongClickable(boolean state) {
        delegate.setLongClickable(state);
    }

    @Override
    public void setContextClickable(boolean state) {
        delegate.setContextClickable(state);
    }

    @Override
    public void setFocusable(boolean state) {
        delegate.setFocusable(state);
    }

    @Override
    public void setFocused(boolean state) {
        delegate.setFocused(state);
    }

    @Override
    public void setAccessibilityFocused(boolean state) {
        delegate.setAccessibilityFocused(state);
    }

    @Override
    public void setCheckable(boolean state) {
        delegate.setCheckable(state);
    }

    @Override
    public void setChecked(boolean state) {
        delegate.setChecked(state);
    }

    @Override
    public void setSelected(boolean state) {
        delegate.setSelected(state);
    }

    @Override
    public void setActivated(boolean state) {
        delegate.setActivated(state);
    }

    @Override
    public void setOpaque(boolean opaque) {
        delegate.setOpaque(opaque);
    }

    @Override
    public void setClassName(String className) {
        delegate.setClassName(className);
    }

    @Override
    public void setContentDescription(CharSequence contentDescription) {
        delegate.setContentDescription(contentDescription);
    }

    @Override
    public void setText(CharSequence text) {
        delegate.setText(text);
    }

    @Override
    public void setText(CharSequence text, int selectionStart, int selectionEnd) {
        delegate.setText(text, selectionStart, selectionEnd);
    }

    @Override
    public void setTextStyle(float size, int fgColor, int bgColor, int style) {
        delegate.setTextStyle(size, fgColor, bgColor, style);
    }

    @Override
    public void setTextLines(int[] charOffsets, int[] baselines) {
        delegate.setTextLines(charOffsets, baselines);
    }

    @Override
    public void setTextIdEntry(@NonNull String entryName) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            delegate.setTextIdEntry(entryName);
        }
    }

    @Override
    public void setHint(CharSequence hint) {
        delegate.setHint(hint);
    }

    @Override
    public void setHintIdEntry(@NonNull String entryName) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            delegate.setHintIdEntry(entryName);
        }
    }

    @Override
    public CharSequence getText() {
        return delegate.getText();
    }

    @Override
    public int getTextSelectionStart() {
        return delegate.getTextSelectionStart();
    }

    @Override
    public int getTextSelectionEnd() {
        return delegate.getTextSelectionEnd();
    }

    @Override
    public CharSequence getHint() {
        return delegate.getHint();
    }

    @Override
    public Bundle getExtras() {
        return delegate.getExtras();
    }

    @Override
    public boolean hasExtras() {
        return delegate.hasExtras();
    }

    @Override
    public void setChildCount(int num) {
        delegate.setChildCount(num);
    }

    @Override
    public int addChildCount(int num) {
        return delegate.addChildCount(num);
    }

    @Override
    public int getChildCount() {
        return delegate.getChildCount();
    }

    @Override
    public AutofillId getAutofillId() {
        return delegate.getAutofillId();
    }

    @Override
    public void setAutofillId(@NonNull AutofillId id) {
        delegate.setAutofillId(id);
    }

    @Override
    public void setAutofillId(@NonNull AutofillId parentId, int virtualId) {
        delegate.setAutofillId(parentId, virtualId);
    }

    @Override
    public void setAutofillType(int type) {
        delegate.setAutofillType(type);
    }

    @Override
    public void setAutofillHints(@Nullable String[] hint) {
        delegate.setAutofillHints(hint);
    }

    @Override
    public void setAutofillValue(AutofillValue value) {
        delegate.setAutofillValue(value);
    }

    @Override
    public void setAutofillOptions(CharSequence[] options) {
        delegate.setAutofillOptions(options);
    }

    @Override
    public void setImportantForAutofill(int mode) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            delegate.setImportantForAutofill(mode);
        }
    }

    @Override
    public void setInputType(int inputType) {
        delegate.setInputType(inputType);
    }

    @Override
    public void setDataIsSensitive(boolean sensitive) {
        delegate.setDataIsSensitive(sensitive);
    }

    @Override
    public void setMinTextEms(int minEms) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            delegate.setMinTextEms(minEms);
        }
    }

    @Override
    public void setMaxTextEms(int maxEms) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            delegate.setMaxTextEms(maxEms);
        }
    }

    @Override
    public void setMaxTextLength(int maxLength) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            delegate.setMaxTextLength(maxLength);
        }
    }

    @Override
    public void asyncCommit() {
        delegate.asyncCommit();
    }

    @Override
    public void setLocaleList(LocaleList localeList) {
        delegate.setLocaleList(localeList);
    }

    @Override
    public HtmlInfo.Builder newHtmlInfoBuilder(@NonNull String tagName) {
        return delegate.newHtmlInfoBuilder(tagName);
    }

    @Override
    public void setHtmlInfo(@NonNull HtmlInfo htmlInfo) {
        delegate.setHtmlInfo(htmlInfo);
    }

    @Override
    public void setPendingCredentialRequest(
        @NonNull GetCredentialRequest request,
        @NonNull OutcomeReceiver<GetCredentialResponse, GetCredentialException> callback
    ) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.VANILLA_ICE_CREAM) {
            delegate.setPendingCredentialRequest(request, callback);
        }
    }

    @Override
    public GetCredentialRequest getPendingCredentialRequest() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.VANILLA_ICE_CREAM) {
            return delegate.getPendingCredentialRequest();
        }
        return null;
    }

    @Override
    public OutcomeReceiver<GetCredentialResponse, GetCredentialException> getPendingCredentialCallback() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.VANILLA_ICE_CREAM) {
            return delegate.getPendingCredentialCallback();
        }
        return null;
    }

    @Override
    public void clearCredentialManagerRequest() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.VANILLA_ICE_CREAM) {
            delegate.clearCredentialManagerRequest();
        }
    }

    // Hidden abstract methods missing from the SDK stubs. Implementing them
    // keeps an unexpected call from failing with AbstractMethodError.

    @SuppressWarnings("unused")
    public void setAssistBlocked(boolean state) {}

    @SuppressWarnings("unused")
    public Rect getTempRect() {
        return new Rect();
    }
}
