package com.genuinemuffinman.mealapp.data.local

import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.google.common.truth.Truth.assertThat
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import java.io.IOException

@RunWith(AndroidJUnit4::class)
class MealAppDatabaseTest {
    private lateinit var db: MealAppDatabase

    @Before
    fun createDb() {
        db = Room.inMemoryDatabaseBuilder(
            ApplicationProvider.getApplicationContext(),
            MealAppDatabase::class.java
        ).build()
    }

    @After
    @Throws(IOException::class)
    fun closeDb() {
        db.close()
    }

    @Test
    fun allDaosAreAvailable() = runBlocking {
        assertThat(db.recipeDao()).isNotNull()
        assertThat(db.recipeIngredientDao()).isNotNull()
        assertThat(db.mealPlanWeekDao()).isNotNull()
        assertThat(db.mealPlanEntryDao()).isNotNull()
        assertThat(db.pantryItemDao()).isNotNull()
        assertThat(db.groceryListItemDao()).isNotNull()
    }

    @Test
    fun schemaOpensAndCloses() = runBlocking {
        val weeks = db.mealPlanWeekDao().observeAll().first()
        assertThat(weeks).isEmpty()
    }
}
